import type { Metadata } from "next";
import Benchmark from "@/components/Benchmark";
import { ConfusionMatrix, F1Dots, HBars, LineChart } from "@/components/Charts";
import { Card, CardTitle } from "@/components/ui/card";
import { CountUp } from "@/components/ui/count-up";
import { FadeIn } from "@/components/ui/fade-in";
import metrics from "../../../public/model/metrics.json";

export const metadata: Metadata = { title: "Model metrics" };

export default function MetricsPage() {
  const m = metrics;
  const L = m.letters;
  const f1 = L.map((l) => m.per_class[l as keyof typeof m.per_class].f1);
  const support = L.map((l) => m.per_class[l as keyof typeof m.per_class].support);
  const worst = L.map((l, i) => ({ l, f: f1[i] })).sort((a, b) => a.f - b.f).slice(0, 3);
  const pctf = (v: number) => `${(v * 100).toFixed(1)}%`;

  const stats = [
    { label: "Test accuracy", node: <CountUp value={m.test_accuracy * 100} decimals={1} suffix="%" />, note: `${m.dataset.test} held-out samples`, accent: true },
    { label: "Macro F1", node: <CountUp value={m.test_macro_f1} decimals={3} />, note: "mean over 26 letters" },
    { label: "Parameters", node: <CountUp value={m.model.params / 1000} decimals={1} suffix="k" />, note: "MLP 63→256→128→26" },
    { label: "ONNX size", node: <CountUp value={Math.round(m.model.onnx_kb)} suffix=" KB" />, note: `ORT CPU ${(m.model.ort_cpu_latency_ms * 1000).toFixed(0)} µs / sample` },
    { label: "Mirrored hands", node: <CountUp value={m.test_accuracy_mirrored_hand * 100} decimals={1} suffix="%" />, note: "test set flipped left ↔ right" },
  ];

  return (
    <div className="flex flex-col gap-6">
      <FadeIn>
        <p className="text-xs font-semibold uppercase tracking-[0.2em] text-violet-300">Model card</p>
        <h1 className="mt-2 font-display text-4xl font-extrabold tracking-tight sm:text-5xl">
          How well does it <span className="text-gradient">actually</span> work?
        </h1>
        <p className="mt-3 max-w-3xl leading-relaxed text-zinc-400">
          Results of <code className="rounded-md bg-white/5 px-1.5 py-0.5 text-violet-200">training/train.py</code> on a held-out test split of{" "}
          {m.dataset.test} hand samples, stratified by letter and source and never seen during training or checkpoint selection. Every number
          below is read straight from the exported <code className="rounded-md bg-white/5 px-1.5 py-0.5 text-violet-200">metrics.json</code>.
        </p>
      </FadeIn>

      <div className="grid grid-cols-2 gap-3 md:grid-cols-5">
        {stats.map((s, i) => (
          <Card key={s.label} delay={i * 0.06} className={`p-4 sm:p-4 ${s.accent ? "col-span-2 md:col-span-1" : ""}`}>
            <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-zinc-500">{s.label}</p>
            <p className={`mt-1 font-display text-3xl font-extrabold tracking-tight ${s.accent ? "text-gradient" : ""}`}>{s.node}</p>
            <p className="mt-1 text-xs text-zinc-500">{s.note}</p>
          </Card>
        ))}
      </div>

      <Card lift={false}>
        <CardTitle sub={`Dot plot with the y-axis zoomed to 0.80–1.00. Hardest letters: ${worst.map((w) => `${w.l} (${w.f.toFixed(2)})`).join(", ")}.`}>
          Per-class F1
        </CardTitle>
        <F1Dots letters={L} f1={f1} support={support} />
        <details className="group mt-3 text-sm">
          <summary className="cursor-pointer list-none text-zinc-400 transition-colors hover:text-white">
            <span className="inline-block transition-transform group-open:rotate-90">▸</span> Show as table
          </summary>
          <div className="mt-3 overflow-x-auto">
            <table className="w-full text-left font-mono text-xs">
              <thead className="text-zinc-500"><tr><th className="py-1">letter</th><th>precision</th><th>recall</th><th>F1</th><th>support</th></tr></thead>
              <tbody>
                {L.map((l) => {
                  const r = m.per_class[l as keyof typeof m.per_class];
                  return (
                    <tr key={l} className="border-t border-white/5">
                      <td className="py-1">{l}</td><td>{r.precision.toFixed(3)}</td><td>{r.recall.toFixed(3)}</td><td>{r.f1.toFixed(3)}</td><td>{r.support}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </details>
      </Card>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
        <Card lift={false}>
          <CardTitle sub="Rows are the true letter, columns the prediction; colour is the share of the row. Off-diagonal mix-ups glow pink.">
            Confusion matrix
          </CardTitle>
          <ConfusionMatrix letters={L} cm={m.confusion_matrix} />
        </Card>
        <div className="flex min-w-0 flex-col gap-6">
          <Card delay={0.05}>
            <CardTitle sub="Same normalised landmark features, same split.">Versus baselines</CardTitle>
            <HBars
              rows={[
                { label: "SignSpeak MLP (augmented)", value: m.test_accuracy, highlight: true },
                { label: "Logistic regression", value: m.baselines.logistic_regression },
                { label: "k-NN (k=5)", value: m.baselines.knn_k5 },
              ]}
            />
          </Card>
          <Card delay={0.1}>
            <CardTitle sub="Test accuracy by source, and when one source is held out of training completely.">Generalisation checks</CardTitle>
            <HBars
              rows={[
                { label: "Test · asl_now (browser webcams)", value: m.test_accuracy_per_source.asl_now, highlight: true },
                { label: "Test · asl_letters (photos)", value: m.test_accuracy_per_source.asl_letters, highlight: true },
                { label: "Train asl_now → test asl_letters", value: m.cross_source.train_asl_now_test_asl_letters },
                { label: "Train asl_letters → test asl_now", value: m.cross_source.train_asl_letters_test_asl_now },
              ]}
            />
            <p className="mt-4 text-xs leading-relaxed text-zinc-500">
              Accuracy drops when a whole source is unseen, which is why the final model mixes both sources. Different cameras and signers matter more than model size.
            </p>
          </Card>
        </div>
      </div>

      <Card lift={false}>
        <CardTitle sub={`${m.model.epochs} epochs, AdamW + OneCycle, ${m.model.train_seconds}s on a laptop CPU. The checkpoint with the best validation accuracy (${pctf(m.best_val_accuracy)}) is exported.`}>
          Training curves
        </CardTitle>
        <div className="grid gap-6 md:grid-cols-2">
          <LineChart data={m.history.map((h) => ({ x: h.epoch, y: h.train_loss }))} label="Training loss (cross-entropy, label smoothing 0.05)" kind="fixed2" />
          <LineChart data={m.history.map((h) => ({ x: h.epoch, y: h.val_acc }))} label="Validation accuracy" kind="pct" color="#00a888" />
        </div>
      </Card>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardTitle sub="Two permissively licensed public sources, normalised into the same landmark space.">Dataset</CardTitle>
          <ul className="space-y-3 text-sm text-zinc-300">
            {[
              ["📸", <><b className="text-white">EitanG98/asl_letters</b> (Unlicense): {m.dataset.images_total} photos; MediaPipe found a hand in {m.dataset.per_source.asl_letters}.</>],
              ["🖐️", <><b className="text-white">sid220/asl-now-fingerspelling</b> (MIT): {m.dataset.per_source.asl_now} landmark sets from several signers on the MediaPipe web tracker.</>],
              ["✂️", <>Split {m.dataset.train} train / {m.dataset.val} val / {m.dataset.test} test, seed 42.</>],
              ["🎲", <>Augmentation: mirroring, ±20° rotation, x-stretch, z-scale, landmark jitter.</>],
            ].map(([icon, body], i) => (
              <li key={i} className="flex gap-3"><span>{icon}</span><span>{body}</span></li>
            ))}
          </ul>
        </Card>
        <Card delay={0.05}>
          <CardTitle sub="Runs the same models this page ships, on your hardware.">Benchmark on your device</CardTitle>
          <Benchmark />
        </Card>
      </div>
    </div>
  );
}
