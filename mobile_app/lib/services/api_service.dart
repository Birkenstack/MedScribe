import 'dart:convert';

import 'package:http/http.dart' as http;

import '../models/scribe_models.dart';

class ApiService {
  ApiService({required this.baseUrl});

  final String baseUrl;

  Future<ScribeResult> processFullTranscript(String transcript) async {
    final uri = Uri.parse('$baseUrl/api/v1/transcript/full');
    final response = await http.post(
      uri,
      headers: {'Content-Type': 'application/json'},
      body: jsonEncode({'transcript': transcript}),
    );

    if (response.statusCode < 200 || response.statusCode >= 300) {
      throw Exception('Backend error (${response.statusCode}): ${response.body}');
    }

    return ScribeResult.fromJson(jsonDecode(response.body) as Map<String, dynamic>);
  }

  Future<StreamTranscriptResponse> processStreamChunk({
    required String sessionId,
    required String chunk,
    required bool isFinal,
  }) async {
    final uri = Uri.parse('$baseUrl/api/v1/transcript/stream');
    final response = await http.post(
      uri,
      headers: {'Content-Type': 'application/json'},
      body: jsonEncode({
        'session_id': sessionId,
        'chunk': chunk,
        'is_final': isFinal,
      }),
    );

    if (response.statusCode < 200 || response.statusCode >= 300) {
      throw Exception('Backend error (${response.statusCode}): ${response.body}');
    }

    return StreamTranscriptResponse.fromJson(
      jsonDecode(response.body) as Map<String, dynamic>,
    );
  }
}
