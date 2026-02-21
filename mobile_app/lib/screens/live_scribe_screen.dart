import 'package:flutter/material.dart';

import '../models/scribe_models.dart';

class LiveScribeScreen extends StatelessWidget {
  const LiveScribeScreen({
    super.key,
    required this.chunkController,
    required this.fullTranscriptController,
    required this.streamedTranscript,
    required this.result,
    required this.loading,
    required this.errorMessage,
    required this.voiceAvailable,
    required this.listening,
    required this.voiceStatus,
    required this.voicePreview,
    required this.correctionModelLabel,
    required this.onSendChunk,
    required this.onFinalizeStream,
    required this.onProcessFull,
    required this.onStartVoice,
    required this.onStopVoice,
  });

  final TextEditingController chunkController;
  final TextEditingController fullTranscriptController;
  final String streamedTranscript;
  final ScribeResult? result;
  final bool loading;
  final String errorMessage;
  final bool voiceAvailable;
  final bool listening;
  final String voiceStatus;
  final String voicePreview;
  final String correctionModelLabel;
  final VoidCallback onSendChunk;
  final VoidCallback onFinalizeStream;
  final VoidCallback onProcessFull;
  final Future<void> Function() onStartVoice;
  final Future<void> Function() onStopVoice;

  @override
  Widget build(BuildContext context) {
    return SingleChildScrollView(
      padding: const EdgeInsets.all(16),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          const _DisclaimerCard(),
          const SizedBox(height: 14),
          Container(
            padding: const EdgeInsets.all(12),
            decoration: BoxDecoration(
              color: const Color(0xFFE8F5E9),
              borderRadius: BorderRadius.circular(8),
            ),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  'Voice Scribe',
                  style: Theme.of(context).textTheme.titleMedium,
                ),
                const SizedBox(height: 6),
                Text('Status: $voiceStatus'),
                const SizedBox(height: 4),
                Text('Correction model: $correctionModelLabel'),
                const SizedBox(height: 8),
                Row(
                  children: [
                    Expanded(
                      child: ElevatedButton.icon(
                        onPressed: loading || listening || !voiceAvailable
                            ? null
                            : () => onStartVoice(),
                        icon: const Icon(Icons.mic),
                        label: const Text('Start Visit'),
                      ),
                    ),
                    const SizedBox(width: 10),
                    Expanded(
                      child: ElevatedButton.icon(
                        onPressed: listening ? () => onStopVoice() : null,
                        icon: const Icon(Icons.stop_circle_outlined),
                        label: const Text('Stop + Finalize'),
                      ),
                    ),
                  ],
                ),
                const SizedBox(height: 8),
                Container(
                  width: double.infinity,
                  padding: const EdgeInsets.all(10),
                  decoration: BoxDecoration(
                    border: Border.all(color: Colors.green.shade200),
                    borderRadius: BorderRadius.circular(8),
                  ),
                  child: Text(
                    voicePreview.isEmpty
                        ? 'Live voice transcript appears here while listening.'
                        : voicePreview,
                    style: const TextStyle(fontStyle: FontStyle.italic),
                  ),
                ),
              ],
            ),
          ),
          const SizedBox(height: 14),
          TextField(
            controller: chunkController,
            maxLines: 3,
            decoration: const InputDecoration(
              labelText: 'Manual streaming chunk',
              hintText: 'Paste latest partial transcript segment...',
              border: OutlineInputBorder(),
            ),
          ),
          const SizedBox(height: 10),
          Row(
            children: [
              Expanded(
                child: ElevatedButton(
                  onPressed: loading ? null : onSendChunk,
                  child: const Text('Send Chunk'),
                ),
              ),
              const SizedBox(width: 10),
              Expanded(
                child: ElevatedButton(
                  onPressed: loading ? null : onFinalizeStream,
                  child: const Text('Finalize Stream'),
                ),
              ),
            ],
          ),
          const SizedBox(height: 18),
          TextField(
            controller: fullTranscriptController,
            minLines: 5,
            maxLines: 8,
            decoration: const InputDecoration(
              labelText: 'Or submit full transcript',
              border: OutlineInputBorder(),
            ),
          ),
          const SizedBox(height: 10),
          ElevatedButton(
            onPressed: loading ? null : onProcessFull,
            child: const Text('Analyze Full Transcript'),
          ),
          const SizedBox(height: 18),
          if (loading) const LinearProgressIndicator() else const SizedBox.shrink(),
          if (errorMessage.isNotEmpty)
            Padding(
              padding: const EdgeInsets.only(top: 8),
              child: Text(
                errorMessage,
                style: const TextStyle(color: Colors.red),
              ),
            ),
          const SizedBox(height: 14),
          Text(
            'Live transcript cache (${streamedTranscript.length} chars)',
            style: Theme.of(context).textTheme.titleSmall,
          ),
          const SizedBox(height: 6),
          Container(
            width: double.infinity,
            padding: const EdgeInsets.all(12),
            decoration: BoxDecoration(
              border: Border.all(color: Colors.grey.shade300),
              borderRadius: BorderRadius.circular(8),
            ),
            child: Text(
              streamedTranscript.isEmpty ? 'No streamed text yet.' : streamedTranscript,
            ),
          ),
          const SizedBox(height: 14),
          Text(
            'Correction events',
            style: Theme.of(context).textTheme.titleSmall,
          ),
          const SizedBox(height: 6),
          ...(result?.correctionEvents ?? const <String>[]).map((item) => Text('• $item')),
          if ((result?.correctionEvents ?? const <String>[]).isEmpty)
            const Text('No correction events yet.'),
        ],
      ),
    );
  }
}

class _DisclaimerCard extends StatelessWidget {
  const _DisclaimerCard();

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.all(12),
      decoration: BoxDecoration(
        color: const Color(0xFFFFF3E0),
        borderRadius: BorderRadius.circular(8),
      ),
      child: const Text(
        'Hackathon demo. For clinician review only. Not medical advice.',
        style: TextStyle(fontWeight: FontWeight.w600),
      ),
    );
  }
}
