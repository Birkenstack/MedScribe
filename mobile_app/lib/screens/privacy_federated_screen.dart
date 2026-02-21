import 'package:flutter/material.dart';

class PrivacyFederatedScreen extends StatelessWidget {
  const PrivacyFederatedScreen({
    super.key,
    required this.apiBaseController,
    required this.onApplyApiBase,
  });

  final TextEditingController apiBaseController;
  final VoidCallback onApplyApiBase;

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
          ElevatedButton(
            onPressed: onApplyApiBase,
            child: const Text('Apply Backend URL'),
          ),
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
