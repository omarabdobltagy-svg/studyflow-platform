import { createStudyFlowApplication } from "./_core/index";

const { server } = await createStudyFlowApplication({ backgroundServices: true });
const configuredPort = Number.parseInt(process.env.PORT ?? "8080", 10);
const port = Number.isInteger(configuredPort) && configuredPort > 0 ? configuredPort : 8080;

server.listen(port, "0.0.0.0", () => {
  console.info(`StudyFlow server listening on port ${port}`);
});
