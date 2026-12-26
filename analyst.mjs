import { pipeline, env } from "./vendor/transformers.min.js";
env.allowLocalModels = false;
env.backends.onnx.wasm.numThreads = 1;
env.backends.onnx.wasm.wasmPaths = new URL(
  "./vendor/",
  self.location.href,
).href;
let model;
self.onmessage = async ({ data }) => {
  try {
    model ??= await pipeline(
      "text-generation",
      "onnx-community/Qwen2.5-0.5B-Instruct",
      {
        device: "wasm",
        dtype: "q8",
        progress_callback(e) {
          if (e.status === "progress" && e.file.endsWith(".onnx"))
            postMessage({ progress: Math.floor(e.progress) });
        },
      },
    );
    postMessage({ ready: true });
    const messages = [
      {
        role: "system",
        content:
          "You are a logistics analyst. Pick the most useful first question to investigate this order. Reply only with the option number.",
      },
      { role: "user", content: data.prompt + "\nBest option number:" },
    ];
    // Rank only the tokens for options that actually exist. No free-form generation.
    const prompt = model.tokenizer.apply_chat_template(messages, {
      tokenize: false,
      add_generation_prompt: true,
    });
    const inputs = model.tokenizer(prompt, { add_special_tokens: false });
    const out = await model.model(inputs);
    const logits = out.logits;
    const count = data.count;
    const start = logits.data.length - logits.dims.at(-1);
    let choice = 0,
      best = -Infinity;
    for (let i = 1; i <= count; i++) {
      const ids = model.tokenizer.encode(String(i), {
        add_special_tokens: false,
      });
      if (ids.length !== 1) continue;
      const score = logits.data[start + ids[0]];
      if (Number.isFinite(score) && score > best) {
        choice = i;
        best = score;
      }
    }
    for (const value of Object.values(out)) value?.dispose?.();
    postMessage({ choice });
  } catch {
    postMessage({ failed: true });
  }
};
