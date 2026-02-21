class ClinicalFacts {
  final int? age;
  final String? duration;
  final List<String> symptoms;
  final List<String> riskFactors;
  final List<String> medications;
  final List<String> allergies;

  ClinicalFacts({
    required this.age,
    required this.duration,
    required this.symptoms,
    required this.riskFactors,
    required this.medications,
    required this.allergies,
  });

  factory ClinicalFacts.fromJson(Map<String, dynamic> json) {
    return ClinicalFacts(
      age: json['age'] as int?,
      duration: json['duration'] as String?,
      symptoms: List<String>.from(json['symptoms'] ?? const []),
      riskFactors: List<String>.from(json['risk_factors'] ?? const []),
      medications: List<String>.from(json['medications'] ?? const []),
      allergies: List<String>.from(json['allergies'] ?? const []),
    );
  }
}

class SoapNoteDraft {
  final String subjective;
  final String objective;
  final String assessment;
  final String plan;
  final bool editable;

  SoapNoteDraft({
    required this.subjective,
    required this.objective,
    required this.assessment,
    required this.plan,
    required this.editable,
  });

  factory SoapNoteDraft.fromJson(Map<String, dynamic> json) {
    return SoapNoteDraft(
      subjective: json['subjective'] as String? ?? '',
      objective: json['objective'] as String? ?? '',
      assessment: json['assessment'] as String? ?? '',
      plan: json['plan'] as String? ?? '',
      editable: json['editable'] as bool? ?? true,
    );
  }

  String asEditableText() {
    return 'S: $subjective\n\nO: $objective\n\nA: $assessment\n\nP: $plan';
  }
}

class EvidencePointer {
  final int start;
  final int end;
  final String snippet;

  EvidencePointer({
    required this.start,
    required this.end,
    required this.snippet,
  });

  factory EvidencePointer.fromJson(Map<String, dynamic> json) {
    return EvidencePointer(
      start: json['start'] as int? ?? 0,
      end: json['end'] as int? ?? 0,
      snippet: json['snippet'] as String? ?? '',
    );
  }
}

class IcdSuggestion {
  final String code;
  final String description;
  final double score;
  final List<EvidencePointer> evidence;

  IcdSuggestion({
    required this.code,
    required this.description,
    required this.score,
    required this.evidence,
  });

  factory IcdSuggestion.fromJson(Map<String, dynamic> json) {
    return IcdSuggestion(
      code: json['code'] as String? ?? '',
      description: json['description'] as String? ?? '',
      score: (json['score'] as num?)?.toDouble() ?? 0,
      evidence: (json['evidence'] as List<dynamic>? ?? const [])
          .map((item) => EvidencePointer.fromJson(item as Map<String, dynamic>))
          .toList(),
    );
  }
}

class PatientSummary {
  final String english;
  final String spanish;
  final String chinese;
  final String disclaimer;

  PatientSummary({
    required this.english,
    required this.spanish,
    required this.chinese,
    required this.disclaimer,
  });

  factory PatientSummary.fromJson(Map<String, dynamic> json) {
    return PatientSummary(
      english: json['english'] as String? ?? '',
      spanish: json['spanish'] as String? ?? '',
      chinese: json['chinese'] as String? ?? '',
      disclaimer: json['disclaimer'] as String? ?? '',
    );
  }
}

class CorrectionModelInfo {
  final String source;
  final int correctionCount;
  final int? modelRound;
  final String? artifactPath;
  final String? updatedAt;
  final String note;

  CorrectionModelInfo({
    required this.source,
    required this.correctionCount,
    required this.modelRound,
    required this.artifactPath,
    required this.updatedAt,
    required this.note,
  });

  factory CorrectionModelInfo.fromJson(Map<String, dynamic> json) {
    return CorrectionModelInfo(
      source: json['source'] as String? ?? 'static_fallback',
      correctionCount: json['correction_count'] as int? ?? 0,
      modelRound: json['model_round'] as int?,
      artifactPath: json['artifact_path'] as String?,
      updatedAt: json['updated_at'] as String?,
      note: json['note'] as String? ?? '',
    );
  }
}

class ScribeResult {
  final String correctedTranscript;
  final List<String> correctionEvents;
  final CorrectionModelInfo correctionModel;
  final ClinicalFacts extractedFacts;
  final SoapNoteDraft soapNoteDraft;
  final List<IcdSuggestion> icd10Suggestions;
  final PatientSummary patientSummary;
  final String disclaimer;

  ScribeResult({
    required this.correctedTranscript,
    required this.correctionEvents,
    required this.correctionModel,
    required this.extractedFacts,
    required this.soapNoteDraft,
    required this.icd10Suggestions,
    required this.patientSummary,
    required this.disclaimer,
  });

  factory ScribeResult.fromJson(Map<String, dynamic> json) {
    return ScribeResult(
      correctedTranscript: json['corrected_transcript'] as String? ?? '',
      correctionEvents: List<String>.from(json['correction_events'] ?? const []),
      correctionModel: json['correction_model'] == null
          ? CorrectionModelInfo(
              source: 'static_fallback',
              correctionCount: 0,
              modelRound: null,
              artifactPath: null,
              updatedAt: null,
              note: '',
            )
          : CorrectionModelInfo.fromJson(
              json['correction_model'] as Map<String, dynamic>,
            ),
      extractedFacts:
          ClinicalFacts.fromJson(json['extracted_facts'] as Map<String, dynamic>),
      soapNoteDraft:
          SoapNoteDraft.fromJson(json['soap_note_draft'] as Map<String, dynamic>),
      icd10Suggestions: (json['icd10_suggestions'] as List<dynamic>? ?? const [])
          .map((item) => IcdSuggestion.fromJson(item as Map<String, dynamic>))
          .toList(),
      patientSummary:
          PatientSummary.fromJson(json['patient_summary'] as Map<String, dynamic>),
      disclaimer: json['disclaimer'] as String? ?? '',
    );
  }
}

class StreamTranscriptResponse {
  final String status;
  final String sessionId;
  final int collectedChars;
  final String? correctedTranscript;
  final ScribeResult? result;
  final String disclaimer;

  StreamTranscriptResponse({
    required this.status,
    required this.sessionId,
    required this.collectedChars,
    required this.correctedTranscript,
    required this.result,
    required this.disclaimer,
  });

  factory StreamTranscriptResponse.fromJson(Map<String, dynamic> json) {
    return StreamTranscriptResponse(
      status: json['status'] as String? ?? 'collecting',
      sessionId: json['session_id'] as String? ?? '',
      collectedChars: json['collected_chars'] as int? ?? 0,
      correctedTranscript: json['corrected_transcript'] as String?,
      result: json['result'] == null
          ? null
          : ScribeResult.fromJson(json['result'] as Map<String, dynamic>),
      disclaimer: json['disclaimer'] as String? ?? '',
    );
  }
}

class FederatedStatusResponse {
  final String status;
  final CorrectionModelInfo correctionModel;
  final String disclaimer;

  FederatedStatusResponse({
    required this.status,
    required this.correctionModel,
    required this.disclaimer,
  });

  factory FederatedStatusResponse.fromJson(Map<String, dynamic> json) {
    return FederatedStatusResponse(
      status: json['status'] as String? ?? 'ok',
      correctionModel: CorrectionModelInfo.fromJson(
        json['correction_model'] as Map<String, dynamic>,
      ),
      disclaimer: json['disclaimer'] as String? ?? '',
    );
  }
}

class ReviewSubmitResponse {
  final String status;
  final String reviewId;
  final String reviewedAt;
  final String clinicianId;
  final String encounterId;
  final String disclaimer;

  ReviewSubmitResponse({
    required this.status,
    required this.reviewId,
    required this.reviewedAt,
    required this.clinicianId,
    required this.encounterId,
    required this.disclaimer,
  });

  factory ReviewSubmitResponse.fromJson(Map<String, dynamic> json) {
    return ReviewSubmitResponse(
      status: json['status'] as String? ?? 'stored',
      reviewId: json['review_id'] as String? ?? '',
      reviewedAt: json['reviewed_at'] as String? ?? '',
      clinicianId: json['clinician_id'] as String? ?? '',
      encounterId: json['encounter_id'] as String? ?? '',
      disclaimer: json['disclaimer'] as String? ?? '',
    );
  }
}
