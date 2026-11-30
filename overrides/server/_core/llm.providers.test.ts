import { beforeEach, describe, expect, it, vi } from "vitest";
vi.mock("./env", () => ({ ENV: { nvidiaApiBaseUrl: "https://integrate.api.nvidia.com/v1", nvidiaApiKey: "nvidia-test-key", nvidiaModel: "nvidia/nemotron-3.5-lightning-30b-a3b" } }));
import { invokeLLM, invokeLLMStream } from "./llm";
const response = (content: string) => new Response(JSON.stringify({ id:"test",created:1,model:"nvidia/nemotron-3.5-lightning-30b-a3b",choices:[{index:0,message:{role:"assistant",content},finish_reason:"stop"}] }),{status:200,headers:{"content-type":"application/json"}});
const details = (call: unknown[]) => { const [url,init] = call as [string,RequestInit]; return {url,init,body:JSON.parse(String(init.body??"{}")) as Record<string,unknown>}; };
beforeEach(()=>{vi.unstubAllGlobals();vi.restoreAllMocks();});
describe("NVIDIA-only provider routing",()=>{
 it("uses the NVIDIA Nemotron endpoint",async()=>{
  const fetchMock=vi.fn().mockResolvedValue(response("NVIDIA response"));vi.stubGlobal("fetch",fetchMock);
  const result=await invokeLLM({messages:[{role:"user",content:"hello"}]});const req=details(fetchMock.mock.calls[0]);
  expect(req.url).toBe("https://integrate.api.nvidia.com/v1/chat/completions");expect(new Headers(req.init.headers).get("authorization")).toBe("Bearer nvidia-test-key");
  expect(req.body.model).toBe("nvidia/nemotron-3.5-lightning-30b-a3b");expect(req.body.temperature).toBe(0.2);expect(fetchMock).toHaveBeenCalledOnce();expect(result.choices[0].message.content).toBe("NVIDIA response");
 });
 it("passes structured JSON mode and disables hidden reasoning",async()=>{
  const fetchMock=vi.fn().mockResolvedValue(response("{\"ok\":true}"));vi.stubGlobal("fetch",fetchMock);
  await invokeLLM({messages:[{role:"user",content:"return JSON"}],response_format:{type:"json_object"},chat_template_kwargs:{enable_thinking:false}});
  const req=details(fetchMock.mock.calls[0]);
  expect(req.body.response_format).toEqual({type:"json_object"});
  expect(req.body.chat_template_kwargs).toEqual({enable_thinking:false});
 });
 it("does not switch providers on NVIDIA errors",async()=>{
  const fetchMock=vi.fn().mockResolvedValue(new Response(JSON.stringify({error:{message:"unauthorized"}}),{status:401}));vi.stubGlobal("fetch",fetchMock);
  await expect(invokeLLM({messages:[{role:"user",content:"hello"}]})).rejects.toThrow(/NVIDIA Nemotron invoke failed: 401/);expect(fetchMock).toHaveBeenCalledOnce();
 });
 it("keeps partial stream errors on the same provider",async()=>{
  let count=0;const streamBody=new ReadableStream<Uint8Array>({pull(controller){if(count++===0){const payload={id:"s",model:"nvidia/nemotron-3.5-lightning-30b-a3b",choices:[{delta:{content:"partial"},finish_reason:null}]};controller.enqueue(new TextEncoder().encode("data: "+JSON.stringify(payload)+"\n\n"));return;}controller.error(new Error("upstream disconnected"));}});
  const fetchMock=vi.fn().mockResolvedValue(new Response(streamBody,{status:200,headers:{"content-type":"text/event-stream"}}));vi.stubGlobal("fetch",fetchMock);
  const tokens:string[]=[];await expect(invokeLLMStream({messages:[{role:"user",content:"hello"}]},token=>tokens.push(token))).rejects.toThrow(/upstream disconnected/);expect(tokens.join("")).toBe("partial");expect(fetchMock).toHaveBeenCalledOnce();
 });
});
