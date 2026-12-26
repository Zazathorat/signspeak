# LinkedIn post (ready to paste)

🤟 I built SignSpeak: it turns American Sign Language fingerspelling into text and speech, live from a webcam, entirely in the browser.

The part I'm proudest of is that I trained the model myself instead of calling an API:

🔹 Extracted 21 3-D hand keypoints from 2,800+ ASL alphabet samples with MediaPipe, using two openly licensed datasets
🔹 Normalised the keypoints (wrist-centred, scale-free) and trained a 53k-parameter neural network in PyTorch, with augmentation so it works for either hand
🔹 Result on a held-out test set: 97.4% accuracy, 0.972 macro-F1. That beats logistic regression by 9.4 points and k-NN by 11.1
🔹 Exported it to ONNX (215 KB) and ran it with onnxruntime-web at 0.07 ms per prediction, faster than the hand tracker by a factor of about 300

On top of the model, a small state machine smooths predictions, debounces repeated letters and inserts spaces when you lower your hand, so you can sign whole sentences and hear them spoken back.

No server, no API keys, no video uploads. Your camera never leaves your device, and it costs $0 to host.

What I learned: the hardest problem wasn't the model, it was generalisation. When I trained on one dataset and tested on the other, accuracy fell to about 75%, so I mixed both sources. Different cameras and different signers mattered more than any architecture change. I published those numbers, along with the confusion matrix and per-letter F1, on a metrics page in the app.

▶ Try it: https://signspeak-flame.vercel.app
💻 Code + training pipeline: https://github.com/Zazathorat/signspeak

Next.js · TypeScript · Tailwind · PyTorch · ONNX Runtime Web · MediaPipe · Vercel

#MachineLearning #ComputerVision #PyTorch #WebDev #Accessibility #ASL #NextJS #OpenToWork #Internship

---

# Resume bullet points

- **Trained and deployed a real-time ASL fingerspelling classifier** (PyTorch MLP on MediaPipe hand landmarks from 2,794 samples across 2 datasets). It reaches **97.4% test accuracy / 0.972 macro-F1**, beating logistic-regression and k-NN baselines by 9.4 and 11.1 points.
- **Shipped fully client-side ML inference** in Next.js + TypeScript by exporting the model to a **215 KB ONNX** file and running it with onnxruntime-web and MediaPipe WASM at **0.07 ms per prediction**. Hosting costs $0 on Vercel and no video leaves the device.
- **Designed a reproducible ML pipeline and evaluation suite** (data download, landmark extraction, augmentation, seeded train/val/test split, confusion matrix, per-class F1, cross-source generalisation, ONNX parity test with 100% matching predictions). A smoothing and debounce state machine on top lets users sign full sentences that are read aloud with text-to-speech.
