import Hero from "@/components/Hero";
import Translator from "@/components/Translator";
import HowItWorks from "@/components/HowItWorks";
import metrics from "../../public/model/metrics.json";

export default function Home() {
  return (
    <div className="flex flex-col gap-14">
      <Hero
        accuracy={metrics.test_accuracy}
        params={metrics.model.params}
        latencyMs={0.08}
        sizeKb={Math.round(metrics.model.onnx_kb)}
      />
      <section id="translator" className="scroll-mt-24">
        <Translator />
      </section>
      <HowItWorks />
    </div>
  );
}
