import { AlipaySubscriptionSmokePage } from './AlipaySubscriptionSmokePage';
// Dev-only container page that aggregates all smoke tests in one scroll view.
import { AudioRecordingSmokePage } from './AudioRecordingSmokePage';
import { OcrSmokePage } from './OcrSmokePage';
import { SttSpeechSmokePage } from './SttSpeechSmokePage';

export function DevOnlyTestPage() {
  return (
    <main className="h-screen w-screen overflow-y-auto bg-background text-foreground">
      <div className="mx-auto w-full max-w-4xl space-y-10 p-6">
        <header className="space-y-2">
          <h1 className="text-lg font-semibold">Dev-Only Test Hub</h1>
          <p className="text-xs text-muted-foreground">
            Aggregated manual smoke tests. Use in development only.
          </p>
        </header>

        <section className="rounded-lg border border-border/60 bg-card/80">
          <AudioRecordingSmokePage />
        </section>

        <section className="rounded-lg border border-border/60 bg-card/80">
          <OcrSmokePage />
        </section>

        <section className="rounded-lg border border-border/60 bg-card/80">
          <SttSpeechSmokePage />
        </section>

        {/* 中文：其中的自动续费 smoke 页仅供开发/沙箱验收，资质取得前暂不投入正式业务。 */}
        <section className="rounded-lg border border-border/60 bg-card/80">
          <AlipaySubscriptionSmokePage />
        </section>
      </div>
    </main>
  );
}
