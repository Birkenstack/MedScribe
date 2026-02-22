import 'dart:async';

import 'package:flutter/material.dart';
import 'package:speech_to_text/speech_recognition_result.dart';
import 'package:speech_to_text/speech_to_text.dart' as stt;

import 'models/scribe_models.dart';
import 'screens/live_scribe_screen.dart';
import 'screens/note_codes_screen.dart';
import 'screens/patient_summary_screen.dart';
import 'screens/privacy_federated_screen.dart';
import 'services/api_service.dart';

void main() {
  runApp(const FederatedAmbientScribeApp());
}

class FederatedAmbientScribeApp extends StatelessWidget {
  const FederatedAmbientScribeApp({super.key});

  @override
  Widget build(BuildContext context) {
    return MaterialApp(
      title: 'Federated Ambient Scribe',
      debugShowCheckedModeBanner: false,
      theme: ThemeData(
        colorScheme: ColorScheme.fromSeed(seedColor: const Color(0xFF1565C0)),
        useMaterial3: true,
      ),
      home: const HomeShell(),
    );
  }
}

class HomeShell extends StatefulWidget {
  const HomeShell({super.key});

  @override
  State<HomeShell> createState() => _HomeShellState();
}

class _HomeShellState extends State<HomeShell> {
  final TextEditingController _chunkController = TextEditingController();
  final TextEditingController _fullTranscriptController = TextEditingController();
  final TextEditingController _soapController = TextEditingController();
  final TextEditingController _clinicianIdController =
      TextEditingController(text: 'demo_clinician');
  final TextEditingController _apiBaseController =
      TextEditingController(text: 'http://127.0.0.1:8000');
  final stt.SpeechToText _speechToText = stt.SpeechToText();

  Timer? _voiceFlushTimer;

  int _currentIndex = 0;
  bool _loading = false;
  bool _listening = false;
  bool _voiceAvailable = false;
  bool _streamSendInFlight = false;
  bool _voiceFinalizing = false;
  bool _clinicianReviewed = false;
  bool _reviewSubmitting = false;

  String _errorMessage = '';
  String _voiceStatus = 'Voice not initialized';
  String _voicePreview = '';
  String _sessionId = DateTime.now().millisecondsSinceEpoch.toString();
  String _streamedTranscript = '';
  String _lastRecognizedWords = '';
  String _pendingVoiceChunk = '';
  String _encounterId = 'enc-${DateTime.now().millisecondsSinceEpoch}';
  String _statusError = '';
  String _reviewStatusMessage = '';

  ScribeResult? _result;
  CorrectionModelInfo? _federatedModelInfo;

  ApiService get _api => ApiService(baseUrl: _apiBaseController.text.trim());

  @override
  void initState() {
    super.initState();
    _initializeVoice();
    _refreshFederatedStatus();
  }

  @override
  void dispose() {
    _voiceFlushTimer?.cancel();
    _speechToText.stop();
    _chunkController.dispose();
    _fullTranscriptController.dispose();
    _soapController.dispose();
    _clinicianIdController.dispose();
    _apiBaseController.dispose();
    super.dispose();
  }

  Future<void> _initializeVoice() async {
    try {
      final available = await _speechToText.initialize(
        onStatus: (status) {
          if ((status == 'done' || status == 'notListening') &&
              _listening &&
              !_voiceFinalizing) {
            _finalizeVoiceSession();
            return;
          }
          if (!mounted) {
            return;
          }
          setState(() {
            _voiceStatus = 'Voice status: $status';
          });
        },
        onError: (error) {
          if (!mounted) {
            return;
          }
          setState(() {
            _errorMessage = 'Voice error: ${error.errorMsg}';
            _listening = false;
            _voiceFlushTimer?.cancel();
          });
        },
      );

      if (!mounted) {
        return;
      }

      setState(() {
        _voiceAvailable = available;
        _voiceStatus = available ? 'Voice ready' : 'Voice unavailable';
      });
    } catch (e) {
      if (!mounted) {
        return;
      }
      setState(() {
        _voiceAvailable = false;
        _voiceStatus = 'Voice initialization failed';
        _errorMessage = 'Unable to initialize speech recognition: $e';
      });
    }
  }

  Future<void> _refreshFederatedStatus() async {
    try {
      final status = await _api.getFederatedStatus();
      if (!mounted) {
        return;
      }
      setState(() {
        _federatedModelInfo = status.correctionModel;
        _statusError = '';
      });
    } catch (e) {
      if (!mounted) {
        return;
      }
      setState(() {
        _statusError = 'Unable to fetch federated status: $e';
      });
    }
  }

  void _registerResult(ScribeResult result, {required String correctedTranscript}) {
    _result = result;
    _federatedModelInfo = result.correctionModel;
    _streamedTranscript = correctedTranscript;
    _soapController.text = result.soapNoteDraft.asEditableText();
    _encounterId = 'enc-${DateTime.now().millisecondsSinceEpoch}';
    _currentIndex = 1;
    _clinicianReviewed = false;
    _reviewStatusMessage = '';
  }

  Future<void> _submitReview() async {
    final result = _result;
    if (result == null) {
      setState(() {
        _reviewStatusMessage = 'No result available to review yet.';
      });
      return;
    }

    final clinicianId = _clinicianIdController.text.trim();
    if (clinicianId.isEmpty) {
      setState(() {
        _reviewStatusMessage = 'Enter clinician ID before finalizing.';
      });
      return;
    }

    if (!_clinicianReviewed) {
      setState(() {
        _reviewStatusMessage = 'Enable clinician review toggle before finalizing.';
      });
      return;
    }

    setState(() {
      _reviewSubmitting = true;
      _reviewStatusMessage = '';
    });

    try {
      final response = await _api.submitReview(
        clinicianId: clinicianId,
        encounterId: _encounterId,
        reviewed: _clinicianReviewed,
        modelSource: result.correctionModel.source,
        soapNote: _soapController.text,
      );
      if (!mounted) {
        return;
      }
      setState(() {
        _reviewStatusMessage =
            'Stored review ${response.reviewId} at ${response.reviewedAt}.';
      });
    } catch (e) {
      if (!mounted) {
        return;
      }
      setState(() {
        _reviewStatusMessage = 'Review submit failed: $e';
      });
    } finally {
      if (mounted) {
        setState(() {
          _reviewSubmitting = false;
        });
      }
    }
  }

  Future<void> _startVoiceCapture() async {
    if (_loading || _listening) {
      return;
    }

    if (!_voiceAvailable) {
      await _initializeVoice();
    }

    if (!_voiceAvailable) {
      setState(() {
        _errorMessage = 'Voice recognition is not available on this device.';
      });
      return;
    }

    setState(() {
      _errorMessage = '';
      _listening = true;
      _voiceFinalizing = false;
      _voiceStatus = 'Listening...';
      _voicePreview = '';
      _lastRecognizedWords = '';
      _pendingVoiceChunk = '';
      _sessionId = DateTime.now().millisecondsSinceEpoch.toString();
      _streamedTranscript = '';
      _result = null;
      _clinicianReviewed = false;
      _reviewStatusMessage = '';
    });

    _voiceFlushTimer?.cancel();
    _voiceFlushTimer = Timer.periodic(const Duration(seconds: 2), (_) {
      _flushVoiceChunk(finalize: false);
    });

    final started = await _speechToText.listen(
      onResult: _onSpeechResult,
      listenMode: stt.ListenMode.dictation,
      partialResults: true,
      cancelOnError: true,
      pauseFor: const Duration(seconds: 4),
      listenFor: const Duration(minutes: 10),
    );

    if (!started && mounted) {
      setState(() {
        _listening = false;
        _voiceFlushTimer?.cancel();
        _voiceStatus = 'Voice start failed';
      });
    }
  }

  Future<void> _stopVoiceCapture() async {
    if (!_listening && !_voiceFinalizing) {
      return;
    }

    await _finalizeVoiceSession();
  }

  Future<void> _finalizeVoiceSession() async {
    if (_voiceFinalizing) {
      return;
    }
    _voiceFinalizing = true;
    try {
      _voiceFlushTimer?.cancel();
      if (_speechToText.isListening) {
        await _speechToText.stop();
      }

      if (mounted) {
        setState(() {
          _listening = false;
          _voiceStatus = 'Finalizing stream...';
        });
      }

      await _flushVoiceChunk(finalize: true);

      if (mounted) {
        setState(() {
          _voiceStatus = 'Voice session complete';
          _lastRecognizedWords = '';
          _pendingVoiceChunk = '';
        });
      }
    } finally {
      _voiceFinalizing = false;
    }
  }

  void _onSpeechResult(SpeechRecognitionResult result) {
    final recognizedWords = result.recognizedWords.trim();
    if (recognizedWords.isEmpty) {
      return;
    }

    final delta = _extractDelta(
      previous: _lastRecognizedWords,
      current: recognizedWords,
    );

    if (!mounted) {
      return;
    }

    setState(() {
      _voicePreview = recognizedWords;
      _lastRecognizedWords = recognizedWords;
      if (delta.isNotEmpty) {
        _pendingVoiceChunk = _pendingVoiceChunk.isEmpty
            ? delta
            : '$_pendingVoiceChunk $delta';
      }
    });

    if (result.finalResult) {
      _flushVoiceChunk(finalize: false);
      if (mounted) {
        setState(() {
          _lastRecognizedWords = '';
        });
      }
    }
  }

  String _extractDelta({required String previous, required String current}) {
    if (previous.isEmpty) {
      return current;
    }

    final previousTrim = previous.trim();
    final currentTrim = current.trim();

    if (currentTrim.length >= previousTrim.length &&
        currentTrim.toLowerCase().startsWith(previousTrim.toLowerCase())) {
      return currentTrim.substring(previousTrim.length).trim();
    }

    if (previousTrim.toLowerCase().startsWith(currentTrim.toLowerCase())) {
      return '';
    }

    return currentTrim;
  }

  Future<void> _flushVoiceChunk({required bool finalize}) async {
    if (_streamSendInFlight) {
      return;
    }

    final chunk = _pendingVoiceChunk.trim();
    if (!finalize && chunk.isEmpty) {
      return;
    }

    _streamSendInFlight = true;
    if (chunk.isNotEmpty) {
      _pendingVoiceChunk = '';
    }

    try {
      final response = await _api.processStreamChunk(
        sessionId: _sessionId,
        chunk: chunk,
        isFinal: finalize,
      );

      if (!mounted) {
        return;
      }

      setState(() {
        _errorMessage = '';
        if (chunk.isNotEmpty) {
          _streamedTranscript = _streamedTranscript.isEmpty
              ? chunk
              : '$_streamedTranscript $chunk';
        }

        if (response.status == 'completed' && response.result != null) {
          _registerResult(
            response.result!,
            correctedTranscript: response.correctedTranscript ?? _streamedTranscript,
          );
          _sessionId = DateTime.now().millisecondsSinceEpoch.toString();
        }
      });
    } catch (e) {
      if (!mounted) {
        return;
      }
      setState(() {
        _errorMessage = 'Voice stream error: $e';
      });
    } finally {
      _streamSendInFlight = false;
    }
  }

  Future<void> _processFullTranscript() async {
    final transcript = _fullTranscriptController.text.trim();
    if (transcript.isEmpty) {
      setState(() => _errorMessage = 'Please enter a transcript.');
      return;
    }

    setState(() {
      _loading = true;
      _errorMessage = '';
    });

    try {
      final result = await _api.processFullTranscript(transcript);
      setState(() {
        _registerResult(result, correctedTranscript: result.correctedTranscript);
      });
    } catch (e) {
      setState(() => _errorMessage = e.toString());
    } finally {
      setState(() => _loading = false);
    }
  }

  Future<void> _sendChunk({required bool finalize}) async {
    final chunk = _chunkController.text;
    if (!finalize && chunk.trim().isEmpty) {
      setState(() => _errorMessage = 'Enter a chunk before sending.');
      return;
    }

    setState(() {
      _loading = true;
      _errorMessage = '';
    });

    try {
      final response = await _api.processStreamChunk(
        sessionId: _sessionId,
        chunk: chunk,
        isFinal: finalize,
      );

      setState(() {
        if (chunk.trim().isNotEmpty) {
          _streamedTranscript =
              _streamedTranscript.isEmpty ? chunk : '$_streamedTranscript\n$chunk';
        }

        if (response.status == 'completed' && response.result != null) {
          _registerResult(
            response.result!,
            correctedTranscript: response.correctedTranscript ?? _streamedTranscript,
          );
          _sessionId = DateTime.now().millisecondsSinceEpoch.toString();
        }
      });

      _chunkController.clear();
    } catch (e) {
      setState(() => _errorMessage = e.toString());
    } finally {
      setState(() => _loading = false);
    }
  }

  void _applyApiBase() {
    setState(() {
      _errorMessage = '';
      _statusError = '';
    });
    ScaffoldMessenger.of(context).showSnackBar(
      const SnackBar(content: Text('Backend URL updated for next request.')),
    );
    _refreshFederatedStatus();
  }

  @override
  Widget build(BuildContext context) {
    final screens = [
      LiveScribeScreen(
        chunkController: _chunkController,
        fullTranscriptController: _fullTranscriptController,
        streamedTranscript: _streamedTranscript,
        result: _result,
        loading: _loading,
        errorMessage: _errorMessage,
        voiceAvailable: _voiceAvailable,
        listening: _listening,
        voiceStatus: _voiceStatus,
        voicePreview: _voicePreview,
        correctionModelLabel: _federatedModelInfo == null
            ? 'unknown'
            : '${_federatedModelInfo!.source} (n=${_federatedModelInfo!.correctionCount})',
        onSendChunk: () => _sendChunk(finalize: false),
        onFinalizeStream: () => _sendChunk(finalize: true),
        onProcessFull: _processFullTranscript,
        onStartVoice: _startVoiceCapture,
        onStopVoice: _stopVoiceCapture,
      ),
      NoteCodesScreen(
        result: _result,
        soapController: _soapController,
        clinicianIdController: _clinicianIdController,
        clinicianReviewed: _clinicianReviewed,
        reviewSubmitting: _reviewSubmitting,
        reviewStatusMessage: _reviewStatusMessage,
        onClinicianReviewedChanged: (value) {
          setState(() {
            _clinicianReviewed = value;
          });
        },
        onSubmitReview: _submitReview,
      ),
      PatientSummaryScreen(result: _result),
      PrivacyFederatedScreen(
        apiBaseController: _apiBaseController,
        onApplyApiBase: _applyApiBase,
        modelInfo: _federatedModelInfo,
        onRefreshStatus: _refreshFederatedStatus,
        statusError: _statusError,
      ),
    ];

    return Scaffold(
      appBar: AppBar(
        title: const Text('Federated Ambient Scribe'),
      ),
      body: screens[_currentIndex],
      bottomNavigationBar: NavigationBar(
        selectedIndex: _currentIndex,
        onDestinationSelected: (index) => setState(() => _currentIndex = index),
        destinations: const [
          NavigationDestination(icon: Icon(Icons.hearing), label: 'Live Scribe'),
          NavigationDestination(icon: Icon(Icons.note_alt), label: 'Note+Codes'),
          NavigationDestination(icon: Icon(Icons.translate), label: 'Summary+Translation'),
          NavigationDestination(icon: Icon(Icons.privacy_tip), label: 'Privacy/Federated'),
        ],
      ),
    );
  }
}
