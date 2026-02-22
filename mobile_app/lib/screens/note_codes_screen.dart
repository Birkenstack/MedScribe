import 'dart:math' as math;

import 'package:flutter/material.dart';

import '../models/scribe_models.dart';

class NoteCodesScreen extends StatefulWidget {
  const NoteCodesScreen({
    super.key,
    required this.result,
    required this.soapController,
    required this.clinicianIdController,
    required this.clinicianReviewed,
    required this.reviewSubmitting,
    required this.reviewStatusMessage,
    required this.onClinicianReviewedChanged,
    required this.onSubmitReview,
  });

  final ScribeResult? result;
  final TextEditingController soapController;
  final TextEditingController clinicianIdController;
  final bool clinicianReviewed;
  final bool reviewSubmitting;
  final String reviewStatusMessage;
  final ValueChanged<bool> onClinicianReviewedChanged;
  final Future<void> Function() onSubmitReview;

  @override
  State<NoteCodesScreen> createState() => _NoteCodesScreenState();
}

class _NoteCodesScreenState extends State<NoteCodesScreen> {
  EvidencePointer? _selectedEvidence;
  String? _selectedCode;

  @override
  void didUpdateWidget(covariant NoteCodesScreen oldWidget) {
    super.didUpdateWidget(oldWidget);
    if (oldWidget.result != widget.result) {
      _selectedEvidence = null;
      _selectedCode = null;
    }
  }

  @override
  Widget build(BuildContext context) {
    if (widget.result == null) {
      return const Center(
        child: Text('Run transcript analysis first to populate Note+Codes.'),
      );
    }

    final result = widget.result!;
    final facts = result.extractedFacts;

    return SingleChildScrollView(
      padding: const EdgeInsets.all(16),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text('Extracted Clinical Facts', style: Theme.of(context).textTheme.titleMedium),
          const SizedBox(height: 8),
          Text('Age: ${facts.age?.toString() ?? 'N/A'}'),
          Text('Duration: ${facts.duration ?? 'N/A'}'),
          Text('Symptoms: ${_joinOrNA(facts.symptoms)}'),
          Text('Risk factors: ${_joinOrNA(facts.riskFactors)}'),
          Text('Medications: ${_joinOrNA(facts.medications)}'),
          Text('Allergies: ${_joinOrNA(facts.allergies)}'),
          const SizedBox(height: 16),
          Text('Editable SOAP Draft', style: Theme.of(context).textTheme.titleMedium),
          const SizedBox(height: 8),
          TextField(
            controller: widget.soapController,
            minLines: 10,
            maxLines: 14,
            decoration: const InputDecoration(
              border: OutlineInputBorder(),
              helperText: 'Editable by clinician before chart sign-off.',
            ),
          ),
          const SizedBox(height: 16),
          Card(
            color: const Color(0xFFE3F2FD),
            child: Column(
              children: [
                Padding(
                  padding: const EdgeInsets.fromLTRB(12, 12, 12, 0),
                  child: TextField(
                    controller: widget.clinicianIdController,
                    decoration: const InputDecoration(
                      border: OutlineInputBorder(),
                      labelText: 'Clinician ID',
                      hintText: 'e.g. dr_smith',
                    ),
                  ),
                ),
                SwitchListTile(
                  title: const Text('Clinician reviewed and edited this note'),
                  subtitle: const Text('Required before mock sign-off/export.'),
                  value: widget.clinicianReviewed,
                  onChanged: widget.onClinicianReviewedChanged,
                ),
                Padding(
                  padding: const EdgeInsets.fromLTRB(12, 0, 12, 12),
                  child: SizedBox(
                    width: double.infinity,
                    child: ElevatedButton.icon(
                      onPressed: widget.clinicianReviewed && !widget.reviewSubmitting
                          ? () => widget.onSubmitReview()
                          : null,
                      icon: widget.reviewSubmitting
                          ? const SizedBox(
                              height: 14,
                              width: 14,
                              child: CircularProgressIndicator(strokeWidth: 2),
                            )
                          : const Icon(Icons.verified),
                      label: const Text('Finalize for Chart (Mock)'),
                    ),
                  ),
                ),
                if (widget.reviewStatusMessage.isNotEmpty)
                  Padding(
                    padding: const EdgeInsets.fromLTRB(12, 0, 12, 12),
                    child: Text(widget.reviewStatusMessage),
                  ),
              ],
            ),
          ),
          const SizedBox(height: 16),
          Text('Ranked ICD-10 Suggestions', style: Theme.of(context).textTheme.titleMedium),
          const SizedBox(height: 8),
          ...result.icd10Suggestions.map(
            (code) => Card(
              child: Padding(
                padding: const EdgeInsets.all(10),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text('${code.code} - ${code.description}'),
                    Text('Score: ${code.score.toStringAsFixed(2)}'),
                    const SizedBox(height: 6),
                    ...code.evidence.asMap().entries.map(
                      (entry) {
                        final evidence = entry.value;
                        return InkWell(
                          onTap: () {
                            setState(() {
                              _selectedEvidence = evidence;
                              _selectedCode = code.code;
                            });
                          },
                          child: Padding(
                            padding: const EdgeInsets.only(bottom: 6),
                            child: Text(
                              'Tap evidence ${entry.key + 1} [${evidence.start}-${evidence.end}]: ${evidence.snippet}',
                              style: TextStyle(
                                fontSize: 12,
                                color: Colors.blue.shade800,
                                decoration: TextDecoration.underline,
                              ),
                            ),
                          ),
                        );
                      },
                    ),
                  ],
                ),
              ),
            ),
          ),
          if (result.icd10Suggestions.isEmpty)
            const Text('No ICD suggestions generated from transcript text.'),
          if (_selectedEvidence != null) ...[
            const SizedBox(height: 12),
            Text(
              'Selected Evidence${_selectedCode == null ? '' : ' ($_selectedCode)'}',
              style: Theme.of(context).textTheme.titleSmall,
            ),
            const SizedBox(height: 6),
            Container(
              width: double.infinity,
              padding: const EdgeInsets.all(12),
              decoration: BoxDecoration(
                color: const Color(0xFFFFF8E1),
                borderRadius: BorderRadius.circular(8),
              ),
              child: RichText(
                text: _buildHighlightedExcerpt(
                  result.correctedTranscript,
                  _selectedEvidence!,
                ),
              ),
            ),
          ],
        ],
      ),
    );
  }

  TextSpan _buildHighlightedExcerpt(String transcript, EvidencePointer evidence) {
    if (transcript.isEmpty) {
      return TextSpan(
        text: evidence.snippet,
        style: const TextStyle(color: Colors.black87),
      );
    }

    final boundedStart = _bound(evidence.start, 0, transcript.length);
    final boundedEnd = _bound(evidence.end, boundedStart, transcript.length);

    final contextStart = math.max(0, boundedStart - 90);
    final contextEnd = math.min(transcript.length, boundedEnd + 90);

    final prefix = transcript.substring(contextStart, boundedStart);
    final highlighted = transcript.substring(boundedStart, boundedEnd);
    final suffix = transcript.substring(boundedEnd, contextEnd);

    return TextSpan(
      style: const TextStyle(color: Colors.black87, height: 1.4),
      children: [
        TextSpan(text: prefix),
        TextSpan(
          text: highlighted,
          style: const TextStyle(
            backgroundColor: Color(0xFFFFF176),
            fontWeight: FontWeight.w700,
          ),
        ),
        TextSpan(text: suffix),
      ],
    );
  }

  int _bound(int value, int min, int max) {
    if (value < min) {
      return min;
    }
    if (value > max) {
      return max;
    }
    return value;
  }

  String _joinOrNA(List<String> items) => items.isEmpty ? 'N/A' : items.join(', ');
}
