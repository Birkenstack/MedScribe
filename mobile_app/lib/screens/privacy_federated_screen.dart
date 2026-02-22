import 'package:flutter/material.dart';

import '../models/scribe_models.dart';

class PrivacyFederatedScreen extends StatelessWidget {
  const PrivacyFederatedScreen({
    super.key,
    required this.apiBaseController,
    required this.onApplyApiBase,
    required this.modelInfo,
    required this.onRefreshStatus,
    required this.statusError,
  });

  final TextEditingController apiBaseController;
  final VoidCallback onApplyApiBase;
  final CorrectionModelInfo? modelInfo;
  final Future<void> Function() onRefreshStatus;
  final String statusError;

  @override
  Widget build(BuildContext context) {
    return SingleChildScrollView(
      padding: const EdgeInsets.all(16),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Container(
            width: double.infinity,
            padding: const EdgeInsets.all(12),
            decoration: BoxDecoration(
              color: const Color(0xFFE3F2FD),
              borderRadius: BorderRadius.circular(8),
            ),
            child: const Text(
              'Privacy mode: No raw clinic transcripts are sent to the federated training server. Only model updates are shared.',
            ),
          ),
          const SizedBox(height: 14),
          Text('Backend Base URL', style: Theme.of(context).textTheme.titleMedium),
          const SizedBox(height: 8),
          TextField(
            controller: apiBaseController,
            decoration: const InputDecoration(
              border: OutlineInputBorder(),
              hintText: 'http://127.0.0.1:8000',
            ),
          ),
          const SizedBox(height: 8),
          Row(
            children: [
              Expanded(
                child: ElevatedButton(
                  onPressed: onApplyApiBase,
                  child: const Text('Apply Backend URL'),
                ),
              ),
              const SizedBox(width: 8),
              Expanded(
                child: OutlinedButton(
                  onPressed: () => onRefreshStatus(),
                  child: const Text('Refresh FL Status'),
                ),
              ),
            ],
          ),
          if (statusError.isNotEmpty)
            Padding(
              padding: const EdgeInsets.only(top: 8),
              child: Text(
                statusError,
                style: const TextStyle(color: Colors.red),
              ),
            ),
          const SizedBox(height: 14),
          Text('Active Correction Model', style: Theme.of(context).textTheme.titleMedium),
          const SizedBox(height: 8),
          _ModelStatusCard(modelInfo: modelInfo),
          const SizedBox(height: 18),
          Text('Federated Learning Demo', style: Theme.of(context).textTheme.titleMedium),
          const SizedBox(height: 8),
          const Text(
            'Simulated correction examples:\n'
            '• chess pains -> chest pains\n'
            '• trophy -> troponin\n'
            '• short of breath -> shortness of breath\n\n'
            'This is a hackathon MVP and must be reviewed by a clinician.',
          ),
          const SizedBox(height: 18),
          const Text(
            'Disclaimer: For clinician review only. Not medical advice.',
            style: TextStyle(fontWeight: FontWeight.bold),
          ),
        ],
      ),
    );
  }
}

class _ModelStatusCard extends StatelessWidget {
  const _ModelStatusCard({required this.modelInfo});

  final CorrectionModelInfo? modelInfo;

  @override
  Widget build(BuildContext context) {
    if (modelInfo == null) {
      return Container(
        width: double.infinity,
        padding: const EdgeInsets.all(12),
        decoration: BoxDecoration(
          color: const Color(0xFFFFF8E1),
          borderRadius: BorderRadius.circular(8),
        ),
        child: const Text('Model status unavailable. Tap Refresh FL Status.'),
      );
    }

    return Container(
      width: double.infinity,
      padding: const EdgeInsets.all(12),
      decoration: BoxDecoration(
        color: modelInfo!.source == 'federated_artifact'
            ? const Color(0xFFE8F5E9)
            : const Color(0xFFFFF8E1),
        borderRadius: BorderRadius.circular(8),
      ),
      child: Text(
        'Source: ${modelInfo!.source}\n'
        'Corrections: ${modelInfo!.correctionCount}\n'
        'Round: ${modelInfo!.modelRound?.toString() ?? 'N/A'}\n'
        'Updated: ${modelInfo!.updatedAt ?? 'N/A'}\n'
        'Artifact: ${modelInfo!.artifactPath ?? 'N/A'}\n'
        'Note: ${modelInfo!.note}',
      ),
    );
  }
}
