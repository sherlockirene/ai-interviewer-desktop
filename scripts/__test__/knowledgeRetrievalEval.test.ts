import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { createKnowledgeImportChunks } from '../../src/shared/documents/knowledgeImportChunks';
import type { DocumentExtraction } from '../../src/shared/documents/types';
import {
  evaluateKnowledgeRetrieval,
  parseKnowledgeRetrievalManifest,
} from '../knowledgeRetrievalEval';

describe('knowledge retrieval evaluation', () => {
  it('keeps the frozen C++ question set tied to evidence-bearing chunks', () => {
    const fixturePath = resolve(
      process.cwd(),
      'docs/benchmarks/cpp-rag-candidate/cpp-retrieval-eval.v1.json'
    );
    const corpusPath = resolve(
      process.cwd(),
      'docs/benchmarks/cpp-rag-candidate/C++面试知识库-含上下文.md'
    );
    const manifest = parseKnowledgeRetrievalManifest(
      JSON.parse(readFileSync(fixturePath, 'utf8')) as unknown
    );
    const corpusText = readFileSync(corpusPath, 'utf8');
    const corpusHash = createHash('sha256').update(corpusText).digest('hex');
    const document: DocumentExtraction = {
      id: 'cpp-eval-corpus-v1',
      text: corpusText,
      pages: [
        {
          pageNumber: 1,
          text: corpusText,
          status: 'text',
          method: 'text',
          blocks: [
            {
              id: 'cpp-eval-corpus-v1:block:1',
              pageNumber: 1,
              text: corpusText,
              method: 'text',
            },
          ],
        },
      ],
      source: {
        name: 'C++面试知识库-含上下文.md',
        mimeType: 'text/markdown',
        format: 'md',
        byteLength: Buffer.byteLength(corpusText),
      },
      warnings: [],
      completeness: 'complete',
    };
    const chunks = createKnowledgeImportChunks({
      knowledgeBaseId: 'cpp-eval-fixture',
      document,
      maxChunkCharacters: 384,
    });
    const chunkTexts = chunks.map(chunk => chunk.text);

    expect(manifest.corpusSha256).toBe(corpusHash);
    expect(manifest.topK).toBe(5);
    expect(
      manifest.cases.filter(
        item => item.split === 'development' && item.answerability === 'answerable'
      )
    ).toHaveLength(11);
    expect(
      manifest.cases.filter(
        item => item.split === 'holdout' && item.answerability === 'answerable'
      )
    ).toHaveLength(19);
    expect(
      manifest.cases.filter(item => item.answerability === 'unanswerable')
    ).toHaveLength(5);
    for (const item of manifest.cases) {
      for (const anchor of item.anchors) {
        expect(corpusText, `${item.id} anchor missing from corpus`).toContain(
          anchor
        );
        expect(
          chunkTexts.some(chunk => chunk.includes(anchor)),
          `${item.id} anchor split across chunks`
        ).toBe(true);
        if (item.split === 'holdout') {
          expect(item.query).not.toContain(anchor);
        }
      }
    }
  });

  it('reports evidence recall and complete-answer evidence separately', () => {
    const cases = parseKnowledgeRetrievalManifest({
      version: 1,
      corpusSha256: 'a'.repeat(64),
      topK: 5,
      cases: [
        {
          id: 'two-evidence',
          split: 'development',
          category: 'concurrency',
          query: 'How does publication work?',
          answerability: 'answerable',
          anchors: ['release publishes data', 'acquire observes publication'],
          sourceRef: 'memory model / q01',
        },
        {
          id: 'one-evidence',
          split: 'holdout',
          category: 'language',
          query: 'What happens after vector growth?',
          answerability: 'answerable',
          anchors: ['old iterators are invalidated'],
          sourceRef: 'vector / q02',
        },
        {
          id: 'no-answer',
          split: 'holdout',
          category: 'out-of-scope',
          query: 'What does the source say about Rust?',
          answerability: 'unanswerable',
          anchors: [],
          sourceRef: null,
        },
      ],
    }).cases;

    const result = evaluateKnowledgeRetrieval(cases, [
      {
        caseId: 'two-evidence',
        retrievedTexts: ['release publishes data', 'unrelated'],
        knowledgeBaseIsolation: true,
      },
      {
        caseId: 'one-evidence',
        retrievedTexts: ['old iterators are invalidated'],
        knowledgeBaseIsolation: true,
      },
      {
        caseId: 'no-answer',
        retrievedTexts: ['nearest unrelated passage'],
        knowledgeBaseIsolation: true,
      },
    ]);

    expect(result.summary).toEqual({
      answerableQueryCount: 2,
      requiredEvidenceCount: 3,
      foundEvidenceCount: 2,
      evidenceRecallAtK: 2 / 3,
      completeEvidenceQueryCount: 1,
      completeEvidenceRateAtK: 1 / 2,
      unanswerableQueryCount: 1,
      knowledgeBaseLeakCount: 0,
    });
    expect(result.bySplit).toMatchObject({
      development: {
        answerableQueryCount: 1,
        requiredEvidenceCount: 2,
        foundEvidenceCount: 1,
        completeEvidenceQueryCount: 0,
        unanswerableQueryCount: 0,
      },
      holdout: {
        answerableQueryCount: 1,
        requiredEvidenceCount: 1,
        foundEvidenceCount: 1,
        completeEvidenceQueryCount: 1,
        unanswerableQueryCount: 1,
      },
    });
    expect(result.perCase[0]).toMatchObject({
      caseId: 'two-evidence',
      foundEvidenceCount: 1,
      missingAnchors: ['acquire observes publication'],
      completeEvidenceFound: false,
    });
    expect(result.perCase[2]).toMatchObject({
      caseId: 'no-answer',
      answerability: 'unanswerable',
      retrievedCount: 1,
      completeEvidenceFound: null,
    });
  });

  it('rejects duplicate IDs and answerability/anchor mismatches', () => {
    const validCase = {
      id: 'duplicate',
      split: 'development',
      category: 'language',
      query: 'A query',
      answerability: 'answerable',
      anchors: ['source evidence'],
      sourceRef: 'section / q01',
    };

    expect(() =>
      parseKnowledgeRetrievalManifest({
        version: 1,
        corpusSha256: 'b'.repeat(64),
      topK: 5,
        cases: [validCase, validCase],
      })
    ).toThrow('retrieval_eval_case_id_duplicate');

    expect(() =>
      parseKnowledgeRetrievalManifest({
        version: 1,
        corpusSha256: 'b'.repeat(64),
      topK: 5,
      cases: [
        {
          ...validCase,
          split: 'development',
          answerability: 'unanswerable',
        },
      ],
      })
    ).toThrow('retrieval_eval_answerability_anchor_mismatch');
  });
});
