import Link from "next/link";
import Translator from "@/components/Translator";
import metrics from "../../public/model/metrics.json";

export default function Home() {
  const acc = (metrics.test_accuracy * 100).toFixed(1);
  return (
    <div className="flex flex-col gap-8">
      <section className="flex flex-col gap-3">
        <span className="w-fit rounded-full border border-violet-400/30 bg-violet-500/10 px-3 py-1 text-xs font-medium text-violet-200">
          Custom-trained model · {acc}% test accuracy · runs offline in your browser
        </span>
        <h1 className="text-3xl font-bold tracking-tight sm:text-5xl">
          Sign it. <span className="bg-gradient-to-r from-violet-400 to-fuchsia-400 bg-clip-text text-transparent">SignSpeak says it.</span>
        </h1>
        <p className="max-w-2xl text-zinc-400">
          Fingerspell the ASL alphabet to your webcam. A MediaPipe hand tracker finds 21 hand keypoints, a {metrics.model.params.toLocaleString("en-US")}-parameter
          neural network trained in PyTorch reads the letter, and a smoothing state machine turns letters into words and speech.{" "}
          <Link href="/metrics" className="text-violet-300 underline-offset-4 hover:underline">See the training results →</Link>
        </p>
      </section>
      <Translator />
    </div>
  );
}
