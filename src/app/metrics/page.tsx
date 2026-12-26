import type { Metadata } from "next";
import Benchmark from "@/components/Benchmark";
import { ConfusionMatrix, F1Bars, HBars, LineChart } from "@/components/Charts";
import metrics from "../../../public/model/metrics.json";

export const metadata: Metadata = { title: "Model metrics" };

function Card({ title, sub, children, className = "" }: { title: string; sub?: string; children: React.ReactNode; className?: string }) {
  return (
    <section className={`rounded-2xl border border-white/10 bg-white/[0.03] p-5 ${className}`}>
      <h2 className="font-semibold">{title}</h2>
      {sub && <p className="mb-4 mt-1 text-sm text-zinc-400">{sub}</p>}
      {children}
    </section>
  );
}

function Stat({ label, value, note }: { label: string; value: string; note: string }) {
  return (
    <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-4">
      <p className="text-xs uppercase tracking-wider text-zinc-500">{label}</p>
      <p className="mt-1 text-3xl font-bold tracking-tight">{value}</p>
      <p className="mt-1 text-xs text-zinc-500">{note}</p>
    </div>
  );
}

export default function MetricsPage() {
  const m = metrics;
  const L = m.letters;
  const f1 = L.map((l) => m.per_class[l as keyof typeof m.per_class].f1);
  const support = L.map((l) => m.per_class[l as keyof typeof m.per_class].support);
  const worst = L.map((l, i) => ({ l, f: f1[i] })).sort((a, b) => a.f - b.f).slice(0, 3);
  const pctf = (v: number) => `${(v * 100).toFixed(1)}%`;

  return (
    <div className="flex flex-col gap-6">
      <header>
        <h1 className="text-3xl font-bold tracking-tight">Model metrics</h1>
        <p className="mt-2 max-w-3xl text-zinc-400">
          Results of <code className="text-violet-300">training/train.py</code> on a held-out test split of {m.dataset.test} hand samples
          (stratified by letter and source, never seen during training or model selection). Every number below is read from the
          exported <code className="text-violet-300">metrics.json</code>.
        </p>
      </header>

      <div className="grid grid-cols-2 gap-3 md:grid-cols-5">
        <Stat label="Test accuracy" value={pctf(m.test_accuracy)} note={`${m.dataset.test} held-out samples`} />
        <Stat label="Macro F1" value={m.test_macro_f1.toFixed(3)} note="mean over 26 letters" />
        <Stat label="Parameters" value={`${(m.model.params / 1000).toFixed(1)}k`} note={m.model.arch.split(" (")[0]} />
        <Stat label="ONNX size" value={`${Math.round(m.model.onnx_kb)} KB`} note={`ORT CPU ${(m.model.ort_cpu_latency_ms * 1000).toFixed(0)} µs / sample`} />
        <Stat label="Mirrored hands" value={pctf(m.test_accuracy_mirrored_hand)} note="test set flipped left↔right" />
      </div>

      <Card title="Per-class F1" sub={`Dot plot, y-axis zoomed to 0.80–1.00. Hardest letters: ${worst.map((w) => `${w.l} (${w.f.toFixed(2)})`).join(", ")}.`}>
        <F1Bars letters={L} f1={f1} support={support} />
        <details className="mt-3 text-sm">
          <summary className="cursor-pointer text-zinc-400 hover:text-white">Show as table</summary>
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

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
        <Card title="Confusion matrix" sub="Rows are the true letter, columns the prediction; colour is the share of the row. Hover a cell for details.">
          <ConfusionMatrix letters={L} cm={m.confusion_matrix} />
        </Card>
        <div className="flex flex-col gap-6">
          <Card title="Versus baselines" sub="Same normalised landmark features, same split.">
            <HBars
              rows={[
                { label: "SignSpeak MLP (augmented)", value: m.test_accuracy, highlight: true },
                { label: "Logistic regression", value: m.baselines.logistic_regression },
                { label: "k-NN (k=5)", value: m.baselines.knn_k5 },
              ]}
            />
          </Card>
          <Card title="Generalisation checks" sub="Test accuracy by source, and when one source is held out of training completely.">
            <HBars
              rows={[
                { label: "Test · asl_now (browser webcams)", value: m.test_accuracy_per_source.asl_now, highlight: true },
                { label: "Test · asl_letters (photos)", value: m.test_accuracy_per_source.asl_letters, highlight: true },
                { label: "Train asl_now → test asl_letters", value: m.cross_source.train_asl_now_test_asl_letters },
                { label: "Train asl_letters → test asl_now", value: m.cross_source.train_asl_letters_test_asl_now },
              ]}
            />
            <p className="mt-3 text-xs text-zinc-500">
              The drop when a whole source is unseen shows why the final model mixes both sources: different cameras and signers
              matter more than model size.
            </p>
          </Card>
        </div>
      </div>

      <Card title="Training curves" sub={`${m.model.epochs} epochs, AdamW + OneCycle, ${m.model.train_seconds}s on a laptop CPU. The checkpoint with the best validation accuracy (${pctf(m.best_val_accuracy)}) is exported.`}>
        <div className="grid gap-6 md:grid-cols-2">
          <LineChart data={m.history.map((h) => ({ x: h.epoch, y: h.train_loss }))} label="Training loss (cross-entropy, label smoothing 0.05)" kind="fixed2" />
          <LineChart data={m.history.map((h) => ({ x: h.epoch, y: h.val_acc }))} label="Validation accuracy" kind="pct" color="#00a888" />
        </div>
      </Card>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card title="Dataset" sub="Two permissively licensed public sources, normalised into the same landmark space.">
          <ul className="space-y-2 text-sm text-zinc-300">
            <li>
              <b>EitanG98/asl_letters</b> (Unlicense): {m.dataset.images_total} photos; MediaPipe found a hand in {m.dataset.per_source.asl_letters} of them.
            </li>
            <li>
              <b>sid220/asl-now-fingerspelling</b> (MIT): {m.dataset.per_source.asl_now} landmark sets from several signers recorded with the MediaPipe web tracker.
            </li>
            <li>Split: {m.dataset.train} train / {m.dataset.val} val / {m.dataset.test} test, seed 42.</li>
            <li>Augmentation: mirroring, ±20° rotation, x-stretch, z-scale, landmark jitter.</li>
          </ul>
        </Card>
        <Card title="Benchmark on your device" sub="Runs the same models this page ships, on your hardware.">
          <Benchmark />
        </Card>
      </div>
    </div>
  );
}
