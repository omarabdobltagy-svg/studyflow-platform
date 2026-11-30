import {useEffect,useMemo,useRef,useState} from "react";
import gsap from "gsap";
type Step={title?:string;category?:string;day?:string;priority?:string;plannerTaskStatus?:string;existingTask?:{status?:string}|null};
type Props={steps:Step[];progress:number;completedCount:number;selectedStepIndex?:number;onSelectStep?:(index:number)=>void;onOpenPlan?:()=>void;compact?:boolean};
const tone=(s:Step,i:number)=>s.plannerTaskStatus==="done"||s.existingTask?.status==="done"?"mint":s.priority==="critical"||s.priority==="high"?"coral":["gold","violet","aqua","rose"][i%4];
const addStagePointerListeners=(element:HTMLDivElement|null,pointer:(event:PointerEvent)=>void,leave:()=>void)=>{
 if(!element)return;
 element.addEventListener("pointermove",pointer,{passive:true});
 element.addEventListener("pointerleave",leave);
};
const removeStagePointerListeners=(element:HTMLDivElement|null,pointer:(event:PointerEvent)=>void,leave:()=>void)=>{
 if(!element)return;
 element.removeEventListener("pointermove",pointer);
 element.removeEventListener("pointerleave",leave);
};

export default function SISPlanScene({steps,progress,completedCount,selectedStepIndex,onSelectStep,onOpenPlan,compact=false}:Props){
 const stageRef=useRef<HTMLDivElement|null>(null),hostRef=useRef<HTMLDivElement|null>(null),nodesRef=useRef<any[]>([]);
 const [webglReady,setWebglReady]=useState(false),[localSelected,setLocalSelected]=useState(0);
 const visible=useMemo(()=>steps.slice(0,6),[steps]),firstOpen=Math.max(0,steps.findIndex(s=>s.plannerTaskStatus!=="done"&&s.existingTask?.status!=="done"));
 const active=selectedStepIndex??localSelected,selected=Number.isInteger(active)&&active>=0&&active<steps.length?active:firstOpen;
 const percent=Math.max(0,Math.min(100,Number.isFinite(progress)?progress:0)),remaining=Math.max(0,steps.length-completedCount);

 useEffect(()=>{
  let disposed=false,renderer:any=null,scene:any=null,camera:any=null,group:any=null,raf=0,observer:ResizeObserver|null=null,resizeHandler:(()=>void)|null=null;
  const animated:any[]=[],disposables:any[]=[],reduce=window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const pointer=(e:PointerEvent)=>{if(!group||reduce||!stageRef.current)return;const r=stageRef.current.getBoundingClientRect();gsap.to(group.rotation,{x:((e.clientY-r.top)/r.height-.5)*.18,y:((e.clientX-r.left)/r.width-.5)*.28,duration:.6,ease:"power3.out",overwrite:"auto"});};
  const leave=()=>{if(group&&!reduce)gsap.to(group.rotation,{x:0,y:0,duration:.7,ease:"power3.out"});};
  const scroll=()=>{if(!group||reduce||!stageRef.current)return;const r=stageRef.current.getBoundingClientRect(),p=Math.max(0,Math.min(1,(innerHeight-r.top)/(innerHeight+r.height)));gsap.to(group.rotation,{z:(p-.5)*.1,duration:.4,ease:"power2.out",overwrite:"auto"});};
  const clean=()=>{if(raf)cancelAnimationFrame(raf);observer?.disconnect();if(resizeHandler)window.removeEventListener("resize",resizeHandler);removeStagePointerListeners(stageRef.current as HTMLDivElement|null,pointer,leave);window.removeEventListener("scroll",scroll);animated.forEach(o=>o.rotation&&gsap.killTweensOf(o.rotation));if(group)gsap.killTweensOf(group);disposables.forEach(o=>{o.geometry?.dispose?.();const ms=Array.isArray(o.material)?o.material:[o.material];ms.filter(Boolean).forEach((m:any)=>m.dispose?.());});renderer?.dispose?.();renderer?.forceContextLoss?.();const canvas=renderer?.domElement as HTMLCanvasElement|undefined;if(canvas?.parentNode)canvas.parentNode.removeChild(canvas);nodesRef.current=[];};
  const build=async()=>{
   try{
    // @ts-ignore Three.js is loaded on demand to keep the first screen lightweight.
    const T:any=await import("three");if(disposed||!hostRef.current)return;
    const host=hostRef.current,w=Math.max(1,host.clientWidth),h=Math.max(1,host.clientHeight);
    renderer=new T.WebGLRenderer({alpha:true,antialias:false,powerPreference:"low-power"});renderer.setPixelRatio(Math.min(devicePixelRatio||1,innerWidth<700?1.15:1.55));renderer.setSize(w,h,false);renderer.setClearColor(0x080b12,0);renderer.outputColorSpace=T.SRGBColorSpace;renderer.toneMapping=T.ACESFilmicToneMapping;host.appendChild(renderer.domElement);
    scene=new T.Scene();scene.fog=new T.FogExp2(0x10111b,.035);camera=new T.PerspectiveCamera(38,w/h,.1,100);camera.position.set(0,0,10.8);group=new T.Group();scene.add(group);
    scene.add(new T.AmbientLight(0xcac7e8,.76));
    [[0xf2c879,42,-3.5,2.6,4],[0x8978ee,30,3.2,-2.1,2.8],[0x64cdb8,14,0,-3,-1]].forEach(([c,i,x,y,z]:number[])=>{const l=new T.PointLight(c,i,18,2);l.position.set(x,y,z);scene.add(l);});
    const core=new T.Mesh(new T.IcosahedronGeometry(1.05,3),new T.MeshStandardMaterial({color:0x292640,metalness:.72,roughness:.28,emissive:0x5a3f91,emissiveIntensity:.46}));group.add(core);disposables.push(core);
    const wire=new T.Mesh(new T.IcosahedronGeometry(1.19,1),new T.MeshBasicMaterial({color:0xd2b36f,wireframe:true,transparent:true,opacity:.22}));group.add(wire);disposables.push(wire);
    [[1.78,.012,0xd8b76f,.74,.48,-.28],[2.38,.008,0x8d7ce8,.46,-.34,.42],[3.18,.006,0x62cdb7,.32,.18,.62]].forEach(([r,t,c,o,x,y]:number[])=>{const ring=new T.Mesh(new T.TorusGeometry(r,t,8,160),new T.MeshBasicMaterial({color:c,transparent:true,opacity:o}));ring.rotation.x=x;ring.rotation.y=y;group.add(ring);animated.push(ring);disposables.push(ring);});
    const count=innerWidth<700?84:150,coords=new Float32Array(count*3);for(let i=0;i<count;i++){const r=2.7+Math.random()*3.4,a=Math.random()*Math.PI*2;coords[i*3]=Math.cos(a)*r;coords[i*3+1]=(Math.random()-.5)*5;coords[i*3+2]=(Math.random()-.5)*4.3;}
    const starGeo=new T.BufferGeometry();starGeo.setAttribute("position",new T.BufferAttribute(coords,3));const stars=new T.Points(starGeo,new T.PointsMaterial({color:0xdac58e,size:.021,transparent:true,opacity:.63}));group.add(stars);animated.push(stars);disposables.push(stars);
    const colors:Record<string,number>={mint:0x67d8bd,coral:0xf18474,gold:0xf0c879,violet:0xa99bff,aqua:0x76d7d0,rose:0xd98aaa},positions:any[]=[],meshNodes:any[]=[];
    visible.forEach((s,i)=>{const a=-Math.PI/2+(i/Math.max(1,visible.length-1))*Math.PI*1.58,pos=new T.Vector3(Math.cos(a)*3.22,Math.sin(a)*1.55,Math.sin(a*1.8)*.48),c=colors[tone(s,i)]??0xf0c879,sel=i===selected;
     const n=new T.Mesh(new T.SphereGeometry(sel?.17:.125,18,18),new T.MeshStandardMaterial({color:c,emissive:c,emissiveIntensity:sel?1.1:.48,metalness:.32,roughness:.22}));n.position.copy(pos);group.add(n);meshNodes.push(n);positions.push(pos);disposables.push(n);
     const halo=new T.Mesh(new T.TorusGeometry(sel?.27:.205,.008,6,48),new T.MeshBasicMaterial({color:c,transparent:true,opacity:sel?.78:.38}));halo.position.copy(pos);halo.lookAt(camera.position);group.add(halo);disposables.push(halo);
    });nodesRef.current=meshNodes;
    if(positions.length>1){const geo=new T.BufferGeometry().setFromPoints(positions),line=new T.Line(geo,new T.LineDashedMaterial({color:0xe3c77f,dashSize:.17,gapSize:.1,transparent:true,opacity:.56}));line.computeLineDistances();group.add(line);disposables.push(line);}
    if(!reduce){gsap.fromTo(group.scale,{x:.82,y:.82,z:.82},{x:1,y:1,z:1,duration:1.18,ease:"expo.out"});gsap.to(core.rotation,{y:Math.PI*2,x:Math.PI*.22,duration:72,repeat:-1,ease:"none"});gsap.to(animated[0].rotation,{z:Math.PI*2,duration:54,repeat:-1,ease:"none"});gsap.to(animated[1].rotation,{z:-Math.PI*2,duration:88,repeat:-1,ease:"none"});}
    const resize=()=>{if(!renderer||!camera||!host.isConnected)return;const nw=Math.max(1,host.clientWidth),nh=Math.max(1,host.clientHeight);renderer.setSize(nw,nh,false);camera.aspect=nw/nh;camera.updateProjectionMatrix();if(reduce)renderer.render(scene,camera);};
    if("ResizeObserver"in window){observer=new ResizeObserver(resize);observer.observe(host);}else{resizeHandler=resize;window.addEventListener("resize",resizeHandler,{passive:true});}
    addStagePointerListeners(stageRef.current as HTMLDivElement|null,pointer,leave);window.addEventListener("scroll",scroll,{passive:true});setWebglReady(true);
    const draw=()=>{if(disposed||!renderer)return;renderer.render(scene,camera);if(!reduce)raf=requestAnimationFrame(draw);};draw();
   }catch{if(!disposed)setWebglReady(false);clean();}
  };
  void build();return()=>{disposed=true;clean();};
 },[visible]);

 useEffect(()=>{nodesRef.current.forEach((n,i)=>{if(!n)return;const on=i===selected;gsap.to(n.scale,{x:on?1.42:1,y:on?1.42:1,z:on?1.42:1,duration:.36,ease:"back.out(2)",overwrite:"auto"});if(n.material)n.material.emissiveIntensity=on?1.25:.48;});},[selected]);
 const choose=(i:number)=>{setLocalSelected(i);onSelectStep?.(i);};
 return <section className={"sis-plan-scene"+(compact?" is-compact":"")} aria-label="الخريطة التفاعلية للخطة">
  <div className="sis-plan-scene-stage" ref={stageRef} data-testid="sis-plan-scene">
   <div className="sis-plan-scene-canvas" ref={hostRef} aria-hidden="true"/><div className="sis-plan-scene-vignette" aria-hidden="true"/>
   <div className="sis-plan-scene-header"><div><span className="sis-plan-scene-kicker">SIS / LIVE EXECUTION MAP</span><h3>مسار تنفيذ خطتك</h3><p>خريطة حية مبنية على مهامك الفعلية، وليست نموذجًا ثابتًا.</p></div><div className="sis-plan-scene-progress"><strong>{percent.toLocaleString("ar-EG")}<small>%</small></strong><span>إنجاز مسجل</span></div></div>
   <div className="sis-plan-scene-bottom"><div className="sis-plan-scene-status"><span><i className="is-live"/>{steps.length.toLocaleString("ar-EG")} خطوة</span><span><i className="is-done"/>{completedCount.toLocaleString("ar-EG")} مكتملة</span><span><i className="is-open"/>{remaining.toLocaleString("ar-EG")} متبقية</span></div>{onOpenPlan&&<button type="button" className="sis-plan-scene-open" onClick={onOpenPlan}>افتح غرفة التخطيط <span aria-hidden="true">↗</span></button>}</div>
   <span className={"sis-plan-scene-engine"+(webglReady?" is-ready":"")}>{webglReady?"THREE.JS · GSAP":"INTERACTIVE MAP"}</span>
  </div>
  {visible.length>0?<div className="sis-plan-scene-step-strip" role="group" aria-label="اختيار خطوة من الخطة">{visible.map((s,i)=>{const done=s.plannerTaskStatus==="done"||s.existingTask?.status==="done",on=i===selected;return <button key={(s as any).plannerTaskId??s.title??i} type="button" className={"sis-plan-scene-step sis-tone-"+tone(s,i)+(on?" is-selected":"")+(done?" is-done":"")} onClick={()=>choose(i)} aria-pressed={on}><span className="sis-plan-scene-step-index">{String(i+1).padStart(2,"0")}</span><span className="sis-plan-scene-step-copy"><strong>{s.title||"مهمة بدون عنوان"}</strong><small>{done?"تم الإنجاز":s.day||s.category||"خطوة في الخطة"}</small></span><i aria-hidden="true"/></button>;})}</div>:<div className="sis-plan-scene-empty">ستظهر الخريطة هنا بعد حفظ أول خطة معتمدة.</div>}
 </section>;
}