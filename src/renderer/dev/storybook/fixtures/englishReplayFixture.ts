import type { DemoReviewSessionBlueprint } from 'renderer/features/demoData/reviewDemoTypes';
import type { DemoSession } from 'renderer/features/demoData/types';

/** English full-application replay content, isolated from seeded user data. */
export const ENGLISH_REPLAY_SESSION: DemoSession = {
  session: {
    id: 'demo-bilibili-backend-001',
    title: '[Full Demo] Bilibili · Backend Engineer',
    description:
      'Second-round interview covering high concurrency, cache consistency, message reliability, and incident response.',
    interviewer: 'Bilibili Backend Interviewer',
    startedAt: Date.now() - 12 * 60 * 60 * 1000,
    endedAt: Date.now() - 12 * 60 * 60 * 1000 + 52 * 60 * 1000,
    tags: ['Backend', 'Experienced hire', 'Round 2', 'Full demo'],
    metadata: {
      interviewContext: {
        resume: {
          rawText:
            'Zhou Hang\nBackend engineer with 4 years of experience, currently responsible for core content-platform services. Skilled in Go, Java, MySQL, Redis, Kafka, and Kubernetes. Led hot-key cache protection and messaging-pipeline improvements, reducing core API P99 latency from 420 ms to 160 ms and message-backlog recovery from 40 minutes to 8 minutes.',
          extractedInfo: {
            name: 'Zhou Hang',
            currentPosition: 'Backend Engineer',
            yearsOfExperience: '4',
            coreSkills: ['Go', 'Java', 'MySQL', 'Redis', 'Kafka', 'Kubernetes'],
            currentCompany: 'Content platform',
            responsibilities: [
              'Own core content-distribution services',
              'Improve reliability and capacity planning',
            ],
            achievements: [
              'Reduced core API P99 latency to 160 ms',
              'Cut backlog recovery time to 8 minutes',
            ],
            targetPosition: 'Backend Engineer',
            strengths: [
              'High-concurrency systems',
              'Observability',
              'Incident reviews',
            ],
          },
          generatedTitle: 'Zhou Hang · Backend Engineer · 4 years',
          compactSummary:
            'Four years building content-platform services, with a focus on concurrency and reliability.',
        },
        jobDescription: {
          rawText:
            'Design and build backend systems for video and community products. Keep high-traffic services reliable. Requires experience with Go or Java, MySQL, Redis, messaging systems, capacity planning, incident response, and cross-team delivery.',
          extractedInfo: {
            position: 'Backend Engineer',
            company: 'Bilibili',
            department: 'Video Platform Engineering',
            experienceRequirement: '3–5 years',
            requiredSkills: [
              'Go or Java',
              'MySQL',
              'Redis',
              'Messaging systems',
              'System design',
            ],
            mainResponsibilities: [
              'Build backend services for video and community products',
              'Maintain reliability of high-traffic services',
            ],
            hardRequirements: [
              'High-concurrency system design',
              'Cache and messaging experience',
            ],
            softRequirements: [
              'Incident review experience',
              'Cross-team collaboration',
            ],
          },
          generatedTitle: 'Bilibili · Backend Engineer',
          compactSummary:
            '3–5 years of experience with high traffic, caching, messaging, and reliability.',
        },
        compactSummary:
          'Zhou Hang, a backend engineer with 4 years of experience, interviewing for Bilibili.',
      },
    },
  },
  cards: [
    {
      cardId: 'demo-bilibili-backend-001-card-1',
      questionText:
        'A homepage video suddenly gets 100× traffic. How would you design caching and rate limiting?',
      summary:
        'Protect the service with layered caching, hot-key detection, request coalescing, and tiered rate limits.',
      keyPoints: [
        'Local and distributed cache layers',
        'Automatic hot-key detection',
        'Request coalescing to prevent cache stampedes',
        'Tiered rate limits and graceful degradation',
      ],
      explanation:
        'Estimate capacity from historical peaks and the traffic multiplier. Use a local cache for extremely hot keys and Redis for shared data, then coalesce duplicate misses. Apply limits by entry point, user, and downstream resource, with static fallbacks for non-critical data. Track hit rate, origin traffic, rejection rate, and P99 latency.',
      reasoning:
        'Start with a capacity estimate, then cover caching, concurrency control, traffic limits, fallbacks, and observability.',
      provider: { id: 'openai', displayName: 'OpenAI' },
      model: 'gpt-4o',
      finalTokenUsage: { input: 920, output: 510 },
      performance: {
        totalDurationMs: 3100,
        streamDeltaCount: 36,
        streamFallbackOccurred: false,
      },
      createdAtOffsetMs: 120_000,
    },
    {
      cardId: 'demo-bilibili-backend-001-card-2',
      questionText:
        'The database update succeeds, but cache invalidation fails. How would you preserve eventual consistency?',
      summary:
        'Treat the database as the source of truth and repair cache failures through retries or change-log replay.',
      keyPoints: [
        'Keep the database authoritative',
        'Retry failed invalidations with a dead-letter alert',
        'Replay database change logs to repair cache state',
        'Define the inconsistency window and idempotency key',
      ],
      explanation:
        'For read-heavy workloads, update the database first and place failed invalidations on a durable retry queue. For tighter consistency needs, consume the database change log and repair the cache asynchronously. Define the tolerated inconsistency window, idempotency behavior, dead-letter handling, and monitoring; delayed double deletion is not a guarantee of strong consistency.',
      reasoning:
        'Clarify the consistency target, then explain the primary path, compensation, idempotency, and limits.',
      provider: { id: 'openai', displayName: 'OpenAI' },
      model: 'gpt-4o',
      finalTokenUsage: { input: 880, output: 470 },
      performance: {
        totalDurationMs: 2950,
        streamDeltaCount: 34,
        streamFallbackOccurred: false,
      },
      createdAtOffsetMs: 480_000,
    },
    {
      cardId: 'demo-bilibili-backend-001-card-3',
      questionText:
        'Kafka consumers are redelivering messages while the backlog is growing. How would you diagnose and fix it?',
      summary:
        'Find the bottleneck from lag and partition distribution, then combine idempotent processing with targeted capacity changes.',
      keyPoints: [
        'Inspect lag by partition',
        'Deduplicate with a stable business idempotency key',
        'Measure processing time and downstream latency',
        'Scale consumers or apply backpressure based on the bottleneck',
      ],
      explanation:
        'Separate producer spikes, partition skew, slow downstream services, and unhealthy consumers using lag, per-message latency, retry rate, and downstream metrics. Handle redelivery with a stable idempotency key. Reduce backlog by adding consumers, batching, or isolating slow work only when the downstream can absorb the extra load.',
      reasoning:
        'Diagnose the source of lag first, then address duplicate side effects and throughput separately.',
      provider: { id: 'openai', displayName: 'OpenAI' },
      model: 'gpt-4o',
      finalTokenUsage: { input: 960, output: 530 },
      performance: {
        totalDurationMs: 3250,
        streamDeltaCount: 39,
        streamFallbackOccurred: false,
      },
      createdAtOffsetMs: 900_000,
    },
    {
      cardId: 'demo-bilibili-backend-001-card-4',
      questionText:
        'Tell me about a production incident you led. Focus on your decisions, trade-offs, and follow-up actions.',
      summary:
        'Build an incident-response loop around impact containment, evidence-based diagnosis, staged recovery, and owned follow-ups.',
      keyPoints: [
        'Contain impact and establish scope',
        'Use metrics, logs, and change history to narrow the cause',
        'Recover through a guarded rollout or rollback',
        'Assign and verify post-incident actions',
      ],
      explanation:
        'Use a timeline to explain impact, your responsibility, key decisions, and outcomes. Contain impact first, then use metrics, logs, and recent changes to narrow the cause. Restore service behind clear rollout and rollback gates. A useful review names an owner, due date, verification method, and follow-up exercise for each action.',
      reasoning:
        'Anchor the story in a timeline and evidence, then show that follow-up actions were completed.',
      provider: { id: 'openai', displayName: 'OpenAI' },
      model: 'gpt-4o',
      finalTokenUsage: { input: 910, output: 520 },
      performance: {
        totalDurationMs: 3180,
        streamDeltaCount: 37,
        streamFallbackOccurred: false,
      },
      createdAtOffsetMs: 1_320_000,
    },
    {
      cardId: 'demo-bilibili-backend-001-card-5',
      questionText:
        'How would you migrate a core recommendation API from one data center to multi-region disaster recovery?',
      summary:
        'Plan the migration around recovery objectives, data consistency, traffic steering, gradual rollout, and rehearsals.',
      keyPoints: [
        'Set recovery time and recovery point objectives',
        'Define replication and conflict handling',
        'Plan traffic steering and failover gates',
        'Validate gradual migration, rollback, and disaster drills',
      ],
      explanation:
        'Set recovery objectives and degradation boundaries from business impact, then map stateful data and cross-region dependencies. Start with read-only traffic and gradually validate capacity, replication lag, and failback. Prevent split brain and conflicting writes with explicit ownership and fencing. Regular drills should verify the recovery path rather than relying on architecture diagrams.',
      reasoning:
        'Define recovery goals first, then cover data, traffic, dependencies, migration, and verification.',
      provider: { id: 'openai', displayName: 'OpenAI' },
      model: 'gpt-4o',
      finalTokenUsage: { input: 1040, output: 590 },
      performance: {
        totalDurationMs: 3460,
        streamDeltaCount: 42,
        streamFallbackOccurred: false,
      },
      createdAtOffsetMs: 1_800_000,
    },
  ],
};

/** English review content aligned with the five real replay questions. */
export const ENGLISH_REPLAY_REVIEW: DemoReviewSessionBlueprint = {
  sessionId: 'demo-bilibili-backend-001',
  candidateReview: true,
  interviewerReview: true,
  cards: [
    {
      candidateAnswerText:
        'I would estimate peak QPS first, use a local cache for very hot keys and Redis for shared data, then coalesce cache misses. I would apply rate limits at the gateway and by user, with a static fallback for non-critical content. I would watch hit rate, origin traffic, rejection rate, and P99 latency.',
      scores: {
        relevance: 75,
        reliability: 60,
        coverage: 55,
        substantiation: 45,
        clarity: 70,
      },
      strength:
        'The answer identifies cache stampedes, rate limiting, and graceful degradation as core concerns.',
      gap:
        'It needs a capacity estimate, hot-key strategy, layered limits, and measurable service-level targets.',
      action:
        'State a peak-traffic assumption, then connect cache layers, request coalescing, limits, fallbacks, and monitoring.',
      competency: 'high-concurrency service design',
      risk: '',
    },
    {
      candidateAnswerText:
        'The database remains the source of truth. I would retry invalidation through a durable queue and alert on dead letters. For stricter requirements, I would consume the database change log to repair cache state. I would make the handler idempotent and define the maximum inconsistency window.',
      scores: {
        relevance: 85,
        reliability: 80,
        coverage: 75,
        substantiation: 70,
        clarity: 85,
      },
      strength:
        'The answer separates the authoritative database from asynchronous cache repair.',
      gap:
        'The tolerated inconsistency window and duplicate-event behavior need clearer validation.',
      action:
        'Name the consistency target, retry policy, idempotency key, dead-letter action, and alert threshold.',
      competency: 'data consistency and cache reliability',
      risk: '',
    },
    {
      candidateAnswerText:
        'I would inspect lag by partition, processing latency, retry rate, and downstream health. A stable business key can make repeated deliveries safe. Then I would decide whether the bottleneck needs more consumers, batching, or isolation of slow work, while checking that downstream capacity can handle the change.',
      scores: {
        relevance: 90,
        reliability: 85,
        coverage: 85,
        substantiation: 75,
        clarity: 85,
      },
      strength:
        'The answer distinguishes consumer lag from duplicate side effects and includes downstream capacity.',
      gap:
        'It could define how partition skew and retry storms are distinguished from a general throughput shortage.',
      action:
        'Compare lag, processing time, retry rate, partition ownership, and downstream latency before scaling.',
      competency: 'Kafka operations and message reliability',
      risk: '',
    },
    {
      candidateAnswerText:
        'During a checkout incident, I coordinated the API and database teams. We paused the risky rollout, used error-rate and latency dashboards to identify a connection-pool regression, and rolled back behind a traffic gate. I then owned the pool limit change, an alert update, and a replay drill.',
      scores: {
        relevance: 95,
        reliability: 90,
        coverage: 90,
        substantiation: 95,
        clarity: 90,
      },
      strength:
        'The answer gives a clear timeline, personal role, evidence, recovery action, and follow-up.',
      gap:
        'The impact window and the measured recovery result would make the incident evidence more concrete.',
      action:
        'Add affected traffic, time to mitigate, the recovery metric, and how the follow-up drill passed.',
      competency: 'incident leadership and operational ownership',
      risk: '',
    },
    {
      candidateAnswerText:
        'I would set recovery time and data-loss objectives with product first. Then I would map write ownership, replication lag, dependencies, and failover gates. I would migrate read traffic gradually, test fencing and conflict handling, and rehearse rollback and failback. Each stage needs a measurable gate and an owner.',
      scores: {
        relevance: 75,
        reliability: 65,
        coverage: 60,
        substantiation: 50,
        clarity: 70,
      },
      strength:
        'The answer covers gradual migration, traffic control, and disaster-recovery exercises.',
      gap:
        'It does not yet define recovery objectives, write-conflict handling, split-brain prevention, dependencies, or failback criteria.',
      action:
        'Set recovery objectives first, then specify data ownership, traffic gates, dependencies, and failback verification.',
      competency: 'multi-region disaster-recovery design',
      risk: '',
    },
  ],
};
