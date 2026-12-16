// 卡片持久语音存储边界，与 Cards 使用同一 SQLite 连接。
import type Database from 'better-sqlite3';
import type {
  CardQuestionSpeechAsset,
  CardQuestionSpeechStorage,
} from 'shared/tts/cardQuestionSpeech';

/** 保存有界 BLOB；墓碑清理触发器与卡片删除处于同一事务。 */
export const createCardQuestionSpeechStore = (
  db: Database.Database
): CardQuestionSpeechStorage & {
  getCardQuestionSpeechHistory: (
    cardId: string
  ) => Promise<CardQuestionSpeechAsset[]>;
  deleteCardQuestionSpeech: (cardId: string, assetId: string) => Promise<void>;
} => {
  db.pragma('foreign_keys = ON');
  db.exec(`CREATE TABLE IF NOT EXISTS CardQuestionSpeech (
    cardId TEXT PRIMARY KEY REFERENCES Cards(cardId) ON DELETE CASCADE,
    id TEXT NOT NULL, questionText TEXT NOT NULL, createdAt INTEGER NOT NULL,
    voiceJson TEXT NOT NULL, audio BLOB NOT NULL, sampleRate INTEGER
  );
  CREATE TABLE IF NOT EXISTS CardQuestionSpeechHistory (
    id TEXT PRIMARY KEY, cardId TEXT NOT NULL REFERENCES Cards(cardId) ON DELETE CASCADE,
    questionText TEXT NOT NULL, createdAt INTEGER NOT NULL,
    voiceJson TEXT NOT NULL, audio BLOB NOT NULL, sampleRate INTEGER
  );
  CREATE TRIGGER IF NOT EXISTS delete_card_question_speech_history
  AFTER UPDATE OF deletedAt ON Cards WHEN NEW.deletedAt IS NOT NULL
  BEGIN DELETE FROM CardQuestionSpeechHistory WHERE cardId=NEW.cardId; END;
  CREATE TRIGGER IF NOT EXISTS delete_card_question_speech
  AFTER UPDATE OF deletedAt ON Cards WHEN NEW.deletedAt IS NOT NULL
  BEGIN DELETE FROM CardQuestionSpeech WHERE cardId=NEW.cardId; END;`);
  const get = (cardId: string): CardQuestionSpeechAsset | null => {
    const row = db
      .prepare(`SELECT s.* FROM CardQuestionSpeech s JOIN Cards c ON c.cardId=s.cardId
      WHERE s.cardId=? AND c.deletedAt IS NULL AND c.archivedAt IS NULL`)
      .get(cardId) as
      | {
          cardId: string;
          id: string;
          questionText: string;
          createdAt: number;
          voiceJson: string;
          audio: Buffer;
          sampleRate: number | null;
        }
      | undefined;
    return row
      ? {
          id: row.id,
          cardId: row.cardId,
          questionText: row.questionText,
          createdAt: row.createdAt,
          voice: JSON.parse(row.voiceJson),
          audio: {
            bytes: Uint8Array.from(row.audio).buffer,
            mimeType: 'audio/wav',
            ...(row.sampleRate ? { sampleRate: row.sampleRate } : {}),
          },
        }
      : null;
  };
  return {
    deleteCardQuestionSpeech: async (cardId, assetId) => {
      db.transaction(() => {
        db.prepare(
          'DELETE FROM CardQuestionSpeechHistory WHERE cardId=? AND id=?'
        ).run(cardId, assetId);
        db.prepare(
          'DELETE FROM CardQuestionSpeech WHERE cardId=? AND id=?'
        ).run(cardId, assetId);
      })();
    },
    getCardQuestionSpeechHistory: async cardId => {
      const rows = db
        .prepare(
          'SELECT s.* FROM CardQuestionSpeechHistory s JOIN Cards c ON c.cardId=s.cardId WHERE s.cardId=? AND c.deletedAt IS NULL AND c.archivedAt IS NULL ORDER BY s.rowid'
        )
        .all(cardId) as Array<{
        id: string;
        cardId: string;
        questionText: string;
        createdAt: number;
        voiceJson: string;
        audio: Buffer;
        sampleRate: number | null;
      }>;
      const history: CardQuestionSpeechAsset[] = rows.map(row => ({
        id: row.id,
        cardId: row.cardId,
        questionText: row.questionText,
        createdAt: row.createdAt,
        voice: JSON.parse(row.voiceJson),
        audio: {
          bytes: Uint8Array.from(row.audio).buffer,
          mimeType: 'audio/wav',
          ...(row.sampleRate ? { sampleRate: row.sampleRate } : {}),
        },
      }));
      const current = get(cardId);
      return current ? [...history, current] : history;
    },
    getCardQuestionSpeech: async cardId => get(cardId),
    saveCardQuestionSpeech: async ({ asset, replaceAssetId }) =>
      db.transaction(() => {
        const card = db
          .prepare(
            'SELECT questionText FROM Cards WHERE cardId=? AND archivedAt IS NULL AND deletedAt IS NULL'
          )
          .get(asset.cardId) as { questionText: string } | undefined;
        if (!card) throw new Error('card_speech_card_unavailable');
        if (card.questionText !== asset.questionText)
          throw new Error('card_speech_question_changed');
        if (
          asset.audio.mimeType !== 'audio/wav' ||
          !(asset.audio.bytes instanceof ArrayBuffer) ||
          asset.audio.bytes.byteLength < 44 ||
          asset.audio.bytes.byteLength > 10 * 1024 * 1024
        )
          throw new Error('card_speech_audio_invalid');
        if (!asset.id?.trim() || !Number.isFinite(asset.createdAt))
          throw new Error('card_speech_input_invalid');
        const existing = get(asset.cardId);
        if (replaceAssetId && existing?.id !== replaceAssetId)
          throw new Error('card_speech_conflict');
        if (existing && !replaceAssetId) return existing;
        if (existing && replaceAssetId)
          db.prepare(
            'INSERT OR IGNORE INTO CardQuestionSpeechHistory (id,cardId,questionText,createdAt,voiceJson,audio,sampleRate) SELECT id,cardId,questionText,createdAt,voiceJson,audio,sampleRate FROM CardQuestionSpeech WHERE cardId=?'
          ).run(asset.cardId);
        // 明确挑选非敏感字段，禁止把带凭据身份或地址的完整路由存进数据库。
        const { providerId, serviceId, model, voiceId, source } = asset.voice;
        db.prepare(`INSERT INTO CardQuestionSpeech (cardId,id,questionText,createdAt,voiceJson,audio,sampleRate)
        VALUES (?,?,?,?,?,?,?) ON CONFLICT(cardId) DO UPDATE SET id=excluded.id,
        questionText=excluded.questionText, createdAt=excluded.createdAt, voiceJson=excluded.voiceJson,
        audio=excluded.audio, sampleRate=excluded.sampleRate`).run(
          asset.cardId,
          asset.id,
          asset.questionText,
          asset.createdAt,
          JSON.stringify({
            providerId,
            serviceId,
            model,
            voiceId,
            ...(source ? { source } : {}),
          }),
          Buffer.from(asset.audio.bytes),
          asset.audio.sampleRate ?? null
        );
        const saved = get(asset.cardId);
        if (!saved) throw new Error('card_speech_write_failed');
        return saved;
      })(),
  };
};
