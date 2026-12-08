import fs from "node:fs";

const manifestData = JSON.parse(
  fs.readFileSync("/home/antigravity/.gemini/jetski/brain/v1/default/jetski_remote_agents_3p_devbox/78ccf18d-2d1a-4745-9b02-602e4a42f587/scratch/edge-worker/assets-manifest.json", "utf8")
);
const { byHash } = manifestData;
const session = JSON.parse(
  fs.readFileSync("/home/antigravity/.gemini/jetski/brain/v1/default/jetski_remote_agents_3p_devbox/78ccf18d-2d1a-4745-9b02-602e4a42f587/scratch/edge-worker/upload-session.json", "utf8")
);

const accountId = "1c99afd0913dbcc55224314e713ae19a";

async function main() {
  if (!session.buckets || session.buckets.length === 0) {
    fs.writeFileSync(
      "/home/antigravity/.gemini/jetski/brain/v1/default/jetski_remote_agents_3p_devbox/78ccf18d-2d1a-4745-9b02-602e4a42f587/scratch/edge-worker/completion-jwt.txt",
      session.jwt
    );
    console.log("NO_BUCKETS_USED_SESSION_JWT");
    return;
  }
  let completionJwt = null;
  for (let i = 0; i < session.buckets.length; i++) {
    const bucket = session.buckets[i];
    const form = new FormData();
    for (const hash of bucket) {
      const info = byHash[hash];
      if (!info) throw new Error(`Missing hash in manifest: ${hash}`);
      const rawBuf = info.minifiedJson
        ? Buffer.from(JSON.stringify(JSON.parse(fs.readFileSync(info.full, "utf8"))))
        : fs.readFileSync(info.full);
      const b64 = rawBuf.toString("base64");
      const blob = new Blob([b64], { type: info.mimeType });
      form.append(hash, blob, info.rel.replace(/^\//, ""));
    }
    const res = await fetch(
      `https://api.cloudflare.com/client/v4/accounts/${accountId}/workers/assets/upload?base64=true`,
      {
        method: "POST",
        headers: { Authorization: `Bearer ${session.jwt}` },
        body: form,
      }
    );
    const json = await res.json();
    console.log(`Bucket ${i + 1}/${session.buckets.length} -> HTTP ${res.status}`, JSON.stringify(json));
    if (!res.ok || json.success === false) {
      throw new Error(`Upload failed on bucket ${i + 1}: ${JSON.stringify(json)}`);
    }
    if (json?.result?.jwt) completionJwt = json.result.jwt;
  }
  if (!completionJwt) throw new Error("Did not receive completionJwt");
  fs.writeFileSync(
    "/home/antigravity/.gemini/jetski/brain/v1/default/jetski_remote_agents_3p_devbox/78ccf18d-2d1a-4745-9b02-602e4a42f587/scratch/edge-worker/completion-jwt.txt",
    completionJwt
  );
  console.log("COMPLETION_JWT_SAVED");
}

main().catch(err => {
  console.error(err);
  process.exitCode = 1;
});
