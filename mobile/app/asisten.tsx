import React, { useState } from 'react';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import {
  PrimaryButton,
  SectionCard,
  StatusPill,
} from '../src/components/UiPrimitives';
import { useApp } from '../src/context/AppContext';
import { askDisasterAssistant } from '../src/lib/api-client';
import { COLORS, RADII, SPACING } from '../src/theme/tokens';

const SUGGESTED_QUESTIONS = [
  'Apa kejadian gempa terbaru dan wilayah mana yang perlu diwaspadai?',
  'Bagaimana status kebutuhan air bersih dan bantuan terkonfirmasi di NTT?',
  'Provinsi mana yang mengalami kenaikan tren bencana tertinggi dalam 7 hari terakhir?',
];

export default function AssistantScreen() {
  const { isOnline } = useApp();
  const [question, setQuestion] = useState('');
  const [loading, setLoading] = useState(false);
  const [answer, setAnswer] = useState<string | null>(null);
  const [meta, setMeta] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function handleAsk(promptText = question) {
    const clean = promptText.trim();
    if (!clean) return;
    if (!isOnline) {
      setError('Asisten Analis AI memerlukan koneksi internet untuk mengambil fakta MCP read-only.');
      return;
    }
    setQuestion(clean);
    setError(null);
    setLoading(true);
    try {
      const res = await askDisasterAssistant(clean);
      setAnswer(res.answer);
      setMeta(
        `Model: ${res.model} (${res.mode}) · MCP Tools: ${
          res.toolsUsed.length > 0 ? res.toolsUsed.join(', ') : 'direct'
        }`
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menghubungi Asisten AI.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <ScrollView style={styles.root} contentContainerStyle={styles.content}>
      <SectionCard>
        <View style={styles.rowBetween}>
          <Text style={styles.title}>Asisten Analis Bencana (Read-Only)</Text>
          <StatusPill label="ZERO-TRUST MCP" tone="safe" />
        </View>
        <Text style={styles.sub}>
          AI hanya membaca data fakta melalui 2 MCP Server (tidak dapat mengubah data atau
          menyetujui bukti).
        </Text>

        <View style={{ gap: 6, marginVertical: SPACING.sm }}>
          {SUGGESTED_QUESTIONS.map((q) => (
            <Pressable
              key={q}
              onPress={() => void handleAsk(q)}
              style={styles.suggestBtn}
            >
              <Text style={styles.suggestText}>{q}</Text>
            </Pressable>
          ))}
        </View>

        <TextInput
          value={question}
          onChangeText={setQuestion}
          multiline
          placeholder="Tanyakan kondisi bencana, selisih bantuan, atau tren provinsi..."
          style={styles.input}
        />

        {error ? <Text style={styles.errorBox}>{error}</Text> : null}

        <PrimaryButton
          label={loading ? 'Menganalisis Fakta Resmi…' : 'Tanya Asisten AI'}
          disabled={loading || !isOnline}
          onPress={() => void handleAsk()}
        />
      </SectionCard>

      {answer ? (
        <SectionCard>
          <Text style={styles.title}>Jawaban Berbasis Sumber</Text>
          {meta ? <Text style={styles.meta}>{meta}</Text> : null}
          <Text style={styles.answerBody}>{answer}</Text>
        </SectionCard>
      ) : null}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: COLORS.canvas },
  content: { padding: SPACING.md, paddingBottom: 36 },
  rowBetween: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 6,
  },
  title: { fontSize: 15, fontWeight: '700', color: COLORS.navyDark },
  sub: { fontSize: 12, color: COLORS.muted, lineHeight: 18 },
  suggestBtn: {
    padding: 10,
    borderRadius: RADII.md,
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: COLORS.canvas,
  },
  suggestText: { fontSize: 12, color: COLORS.navy, fontWeight: '600' },
  input: {
    minHeight: 86,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADII.md,
    backgroundColor: COLORS.surface,
    padding: SPACING.md,
    fontSize: 14,
    textAlignVertical: 'top',
    marginVertical: SPACING.md,
  },
  errorBox: {
    backgroundColor: COLORS.dangerBg,
    color: COLORS.danger,
    padding: 10,
    borderRadius: RADII.sm,
    fontSize: 12,
    marginBottom: SPACING.md,
  },
  meta: { fontSize: 11, color: COLORS.teal, fontWeight: '600', marginBottom: 8 },
  answerBody: { fontSize: 13, color: COLORS.text, lineHeight: 20 },
});
