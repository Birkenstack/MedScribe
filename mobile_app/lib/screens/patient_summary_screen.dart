import 'package:flutter/material.dart';

import '../models/scribe_models.dart';

class PatientSummaryScreen extends StatelessWidget {
  const PatientSummaryScreen({
    super.key,
    required this.result,
  });

  final ScribeResult? result;

  @override
  Widget build(BuildContext context) {
    if (result == null) {
      return const Center(
        child: Text('Run transcript analysis to generate patient-friendly summaries.'),
      );
    }

    final summary = result!.patientSummary;
    return SingleChildScrollView(
      padding: const EdgeInsets.all(16),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text('English', style: Theme.of(context).textTheme.titleMedium),
          const SizedBox(height: 6),
          _SummaryCard(text: summary.english),
          const SizedBox(height: 12),
          Text('Spanish', style: Theme.of(context).textTheme.titleMedium),
          const SizedBox(height: 6),
          _SummaryCard(text: summary.spanish),
          const SizedBox(height: 12),
          Text('Chinese', style: Theme.of(context).textTheme.titleMedium),
          const SizedBox(height: 6),
          _SummaryCard(text: summary.chinese),
          const SizedBox(height: 14),
          Text(
            summary.disclaimer,
            style: const TextStyle(fontWeight: FontWeight.bold),
          ),
        ],
      ),
    );
  }
}

class _SummaryCard extends StatelessWidget {
  const _SummaryCard({required this.text});

  final String text;

  @override
  Widget build(BuildContext context) {
    return Container(
      width: double.infinity,
      padding: const EdgeInsets.all(12),
      decoration: BoxDecoration(
        color: const Color(0xFFF1F8E9),
        borderRadius: BorderRadius.circular(8),
      ),
      child: Text(text),
    );
  }
}
