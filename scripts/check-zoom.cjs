// Browser check for zooming the canvas (PLAN.md §6): real two-finger touches in a
// template, in "Make your own", and Ctrl + scroll on a desktop screen.
//   npm run build && npm run preview   (in another terminal)
//   node scripts/check-zoom.cjs [template|freeform|text|desktop]
// BASE sets the app URL. T, F, X and D in the output name the parts.
const {chromium,devices}=require('playwright');
const B = process.env.BASE ?? 'http://localhost:4173/';
const only = process.argv[2];
let bad=0;const ok=(n,c,x='')=>{if(!c)bad++;console.log((c?'ok   ':'FAIL ')+n+(c?'':'  '+JSON.stringify(x)))};
const near=(a,b,t=1.5)=>Math.abs(a-b)<=t;
async function open(b,url,o={}){const p=await(await b.newContext({...devices['Pixel 7'],colorScheme:'light',serviceWorkers:'block',...o})).newPage();p.setDefaultTimeout(5000);p.on('pageerror',e=>{bad++;console.log('PAGE ERROR',e.message)});await p.goto(B+url);return p}
const photos=async p=>{const b64=await p.evaluate(()=>{const c=document.createElement('canvas');c.width=1600;c.height=1200;const x=c.getContext('2d');x.fillStyle='#c8577a';x.fillRect(0,0,1600,1200);x.fillStyle='#2b2f63';x.fillRect(400,300,500,500);return c.toDataURL('image/jpeg').split(',')[1]});return[1,2,3,4].map(i=>({name:i+'.jpg',mimeType:'image/jpeg',buffer:Buffer.from(b64,'base64')}))};
async function tools(p){const c=await p.context().newCDPSession(p);const T=(type,pts,timestamp)=>c.send('Input.dispatchTouchEvent',{type,touchPoints:pts.map(([x,y,id],i)=>({x,y,id:id??i})),...(timestamp&&{timestamp})});const w=ms=>p.waitForTimeout(ms);
return{T,w,
 async pinch(a,b,a1,b1,o={}){
 // A first finger that slips before the second lands: the events carry their own times, 16 ms
 // apart, so a busy machine can't push the second finger out of the app's 300 ms window.
 const t0=o.first?Date.now()/1000:0,at=k=>t0&&t0+k*.016;
 await T('touchStart',[a],at(0));if(o.first){for(let i=1;i<=3;i++)await T('touchMove',[[a[0]+o.first*i/3,a[1]]],at(i))}if(o.gap)await w(o.gap);await T('touchStart',[a,b],at(4));const f=(u,v,i)=>[u[0]+(v[0]-u[0])*i/10,u[1]+(v[1]-u[1])*i/10];for(let i=1;i<=10;i++)await T('touchMove',[f(a,a1,i),f(b,b1,i)]);if(o.lift){await T('touchEnd',[a1]);await w(60);await T('touchMove',[[a1[0]+60,a1[1]+60]]);}await T('touchEnd',[]);await w(180)},
 async drag(a,b){await T('touchStart',[a]);for(let i=1;i<=8;i++)await T('touchMove',[[a[0]+(b[0]-a[0])*i/8,a[1]+(b[1]-a[1])*i/8]]);await T('touchEnd',[]);await w(150)},
 st:()=>p.evaluate(()=>{const s=window.__collage.store,g=s.getState();const k=window.Konva?.stages?.[0];return{zoom:g.viewZoom,sel:g.selectedId,past:s.temporal.getState().pastStates.length,doc:JSON.stringify(g.doc),slide:g.viewSlide}}),
 view:()=>p.evaluate(()=>{const st=window.Konva.stages.at(-1);return{x:st.x(),y:st.y(),s:st.scaleX(),drag:st.draggable(),listen:st.listening(),w:st.width(),h:st.height()}}),
 at:(x,y)=>p.evaluate(([x,y])=>{const st=window.Konva.stages.at(-1);return[st.x()+x*st.scaleX(),st.y()+y*st.scaleX()]},[x,y])}}
async function template(b){const p=await open(b,'?debug#/new/good-things-3');await p.waitForURL(/#\/p\//);await p.waitForSelector('canvas');await p.waitForTimeout(900);const t=await tools(p);let picker=0;p.on('filechooser',()=>picker++);
 const v0=await t.view();await t.pinch([150,330],[230,330],[80,330],[300,330]);let s=await t.st(),v=await t.view();
 ok('T pinch on empty frame zooms',near(s.zoom,2.75,.15),s.zoom);ok('T ...and opens no photo picker',picker===0);
 ok('T point under fingers stays',near((190-v0.x)/v0.s,(190-v.x)/v.s,4),[v0,v]);ok('T canvas listens and drags again',v.listen&&v.drag,v);
 await t.drag([300,500],[200,380]);let v2=await t.view();ok('T one finger moves both ways when zoomed',near(v2.x-v.x,-100,8)&&near(v2.y-v.y,-120,8),[v,v2]);
 await p.locator('.zoom-btn').tap();await t.w(450);v2=await t.view();s=await t.st();ok('T Fit goes back exactly',s.zoom===1&&near(v2.s,v0.s,.0001)&&near(v2.y,v0.y,.01),[v0,v2]);
 await t.drag([300,640],[150,540]);const v3=await t.view();ok('T fitted: drag moves sideways only',near(v3.y,v0.y,.01)&&v3.x<v2.x-90,[v2,v3]);await t.drag([100,640],[400,640]);
 await p.setInputFiles('[data-testid="photo-input"]',await photos(p));await p.waitForFunction(()=>Object.keys(window.__collage.store.getState().fills).length===4);await t.w(600);
 const fr=await p.evaluate(()=>window.__collage.store.getState().doc.elements.find(e=>e.kind==='photoFrame'));let c=await t.at(fr.box.x+fr.box.w*.35,fr.box.y+fr.box.h/2);
 await p.evaluate(()=>window.__collage.store.getState().select(null));await t.w(100);await p.touchscreen.tap(...c);await t.w(200);ok('T tap selects photo',(await t.st()).sel===fr.id);
 const f0=await p.evaluate(id=>window.__collage.store.getState().fills[id].zoom,fr.id);await t.pinch([150,c[1]],[230,c[1]],[110,c[1]],[270,c[1]]);const f1=await p.evaluate(id=>window.__collage.store.getState().fills[id].zoom,fr.id);s=await t.st();ok('T pinch on selected photo zooms the photo, not the canvas',f1>f0*1.6&&s.zoom===1,[f0,f1,s.zoom]);
 await p.locator('.zoom-btn').tap();await t.w(450);s=await t.st();ok('T Zoom button zooms to the photo',s.zoom===1.5,s.zoom);v=await t.view();await p.locator('.tray-done').tap();await t.w(150);v2=await t.view();ok('T Done deselects and keeps the view',(await t.st()).sel===null&&near(v.x,v2.x,.5)&&near(v.y,v2.y,.5),[v,v2]);
 const tx=await p.evaluate(()=>window.__collage.store.getState().doc.elements.find(e=>e.kind==='text'));await p.evaluate(id=>window.__collage.store.getState().select(id),tx.id);await t.w(120);v2=await t.view();ok('T selecting keeps the view',near(v.x,v2.x,.5)&&near(v.y,v2.y,.5),[v,v2]);
 await t.pinch([150,300],[230,300],[110,300],[270,300]);s=await t.st();ok('T selected template text: pinch zooms the canvas, stays selected',s.zoom>2&&s.sel===tx.id,[s.zoom,s.sel]);
 const z=s.zoom;v=await t.view();await p.getByRole('button',{name:'Text style'}).tap();await t.w(500);v2=await t.view();ok('T Style menu keeps the zoom',near(v2.s,v.s,.001),[v,v2]);await p.getByRole('button',{name:'Text style'}).tap();await t.w(500);v2=await t.view();ok('T closing the menu brings the view back',near(v.x,v2.x,1)&&near(v.y,v2.y,1),[v,v2]);
 await p.getByRole('button',{name:'Edit text'}).tap();await t.w(500);await p.setViewportSize({width:412,height:520});await t.w(400);await p.getByRole('button',{name:'Done'}).tap();await t.w(200);await p.setViewportSize({width:412,height:839});await t.w(500);v2=await t.view();ok('T typing and the keyboard bring the view back',near((206-v.x)/v.s,(206-v2.x)/v2.s,6)&&near(v.s,v2.s,.01)&&near(v.y,v2.y,3),[v,v2]);
 await p.context().close()}
async function freeform(b){const p=await open(b,'?debug#/make');await p.getByRole('button',{name:/create|start/i}).last().tap();await p.waitForURL(/#\/p\//);await p.waitForSelector('canvas');await p.waitForTimeout(700);const t=await tools(p);
 await p.evaluate(()=>{const g=window.__collage.store.getState();const R=(id,x,y,w,h,fill)=>({id,kind:'shape',shape:'rect',fill,box:{x,y,w,h,rotation:0},locked:false});g.addElements([R('big',100,200,800,700,'#8ea2ff'),R('tiny',500,1000,40,40,'#c8451f')]);g.select(null)});await t.w(200);
 let c=await t.at(500,500);let s0=await t.st();
 await t.pinch(c,[c[0]+90,c[1]],[c[0]-60,c[1]],[c[0]+150,c[1]]);let s=await t.st();ok('F nothing selected: pinch over an item zooms, no change to the item',s.zoom>1.8&&s.doc===s0.doc&&s.past===s0.past&&s.sel===null,[s.zoom,s.past,s0.past,s.sel]);
 await p.locator('.zoom-btn').tap();await t.w(450);c=await t.at(500,500);await t.pinch(c,[c[0]+90,c[1]],[c[0]-60,c[1]],[c[0]+150,c[1]],{first:14});s=await t.st();ok('F first finger slips first: item put back, no undo step',s.zoom>1.5&&s.doc===s0.doc&&s.past===s0.past&&s.sel===null,[s.zoom,s.doc===s0.doc,s.past,s0.past,s.sel]);
 const pos=await p.evaluate(()=>{const n=window.Konva.stages.at(-1).findOne('#big');return[n.x(),n.y(),n.isDragging()]});ok('F ...and its node is back in place',near(pos[0],500,.1)&&near(pos[1],550,.1)&&!pos[2],pos);
 await p.locator('.zoom-btn').tap();await t.w(450);c=await t.at(500,500);await t.pinch(c,[c[0]+90,c[1]],[c[0]-60,c[1]],[c[0]+150,c[1]],{lift:true});const v=await t.view();s=await t.st();ok('F lifting one finger ends it without a jump',s.doc===s0.doc&&s.sel===null&&v.listen&&v.drag&&near((c[0]+45-v.x)/v.s,(await t.at(0,0),640),40),[v,s.sel]);
 await p.locator('.zoom-btn').tap();await t.w(450);
 await t.drag(await t.at(500,500),await t.at(600,500));s=await t.st();ok('F dragging an item still moves it, one undo step',s.past===s0.past+1&&JSON.parse(s.doc).elements[0].box.x>150,s.past);await p.getByRole('button',{name:'Undo'}).tap();await t.w(150);
 await p.evaluate(()=>window.__collage.store.getState().select('tiny'));await t.w(150);s0=await t.st();c=await t.at(500,400);await t.pinch(c,[c[0]+80,c[1]],[c[0]-40,c[1]],[c[0]+120,c[1]]);s=await t.st();const tw=JSON.parse(s.doc).elements.find(e=>e.id==='tiny').box.w;ok('F selected tiny item: pinch anywhere resizes it once',near(tw,80,6)&&s.zoom===1&&s.past===s0.past+1&&s.sel==='tiny',[tw,s.zoom,s.past,s0.past]);
 await p.locator('.zoom-btn').tap();await t.w(450);s=await t.st();const q=await t.at(520,1020);ok('F Zoom goes to the tiny item at 300%',s.zoom===3&&near(q[0],206,3),[s.zoom,q]);
 const v1=await t.view();await p.getByRole('button',{name:'Undo'}).tap();await t.w(200);const v2=await t.view();ok('F undo keeps the view',near(v1.x,v2.x,.5)&&near(v1.y,v2.y,.5)&&v1.s===v2.s,[v1,v2]);
 await p.locator('.tray-done').tap();await t.w(100);await p.getByRole('button',{name:/^(Add )?text$/i}).first().tap();await t.w(300);const tb=await p.evaluate(()=>window.__collage.store.getState().doc.elements.at(-1));ok('F new text lands in view',tb.kind==='text'&&Math.abs(tb.box.y+tb.box.h/2-1020)<130,tb.box);
 await p.context().close()}
// Typing or styling text must not throw your view away: same zoom, and the canvas moves only to uncover the text.
async function text(b){for(const zoomed of [false,true]){const n=zoomed?'X zoomed: ':'X fitted: ';const p=await open(b,'?debug#/new/good-things-3');await p.waitForURL(/#\/p\//);await p.waitForSelector('canvas');await p.waitForTimeout(900);const t=await tools(p);
 const el=()=>p.evaluate(()=>window.__collage.store.getState().doc.elements.find(e=>e.kind==='text'));const id=(await el()).id;await p.evaluate(id=>window.__collage.store.getState().select(id),id);await t.w(150);if(zoomed)await t.pinch([60,500],[140,500],[30,500],[230,500]);
 const box=async()=>{const v=await t.view(),{box:b}=await el();return{s:v.s,x:v.x,y:v.y,top:v.y+b.y*v.s,bottom:v.y+(b.y+b.h)*v.s}};const v0=await box();
 const same=(a,b)=>near(a.s,b.s,.0001);
 const free=()=>p.evaluate(()=>{const d=document.querySelector('.dropup')??document.querySelector('.tray');return[document.querySelector('.toolbar').getBoundingClientRect().bottom,d.getBoundingClientRect().top]});
 await p.getByRole('button',{name:'Text style'}).tap();await t.w(400);let v=await box(),[top,low]=await free();
 ok(n+'Style keeps the zoom and does not move sideways',same(v,v0)&&near(v.x,v0.x,1),[v0,v]);ok(n+'text shows above the Style menu',zoomed?v.top<low-60&&v.bottom>top+60:v.top>=top&&v.bottom<=low,[v,top,low]);
 const size=k=>p.evaluate(k=>{const s=window.__collage.store.getState(),e=s.doc.elements.find(e=>e.kind==='text');s.updateElement(e.id,{size:e.size*k,box:{...e.box,h:e.box.h*k}})},k);
 await size(.8);await t.w(120);let v2=await box();ok(n+'smaller text does not move the canvas',near(v2.x,v.x,.5)&&near(v2.y,v.y,zoomed?80:.5),[v,v2]);await size(1.25);await t.w(120);
 await p.getByRole('button',{name:/^Font/}).tap();await t.w(400);v2=await box();ok(n+'Font menu leaves the view alone',same(v2,v)&&near(v2.x,v.x,.5)&&near(v2.y,v.y,zoomed?80:.5),[v,v2]);await p.getByRole('button',{name:/^Font/}).tap();await t.w(300);
 v=await box();ok(n+'closing the menu puts the view back',same(v,v0)&&near(v.x,v0.x,1)&&near(v.y,v0.y,1),[v0,v]);
 await p.getByRole('button',{name:'Edit text'}).tap();await t.w(300);await p.setViewportSize({width:412,height:520});await t.w(400);v=await box();ok(n+'typing keeps the zoom',same(v,v0),[v0,v]);
 await p.keyboard.press('Control+End');await p.keyboard.type('\nand a much longer line than before\nlast');await t.w(250);
 const c=await p.evaluate(()=>{const ta=document.querySelector('.text-edit'),r=ta.getBoundingClientRect(),st=window.Konva.stages.at(-1),b=window.__collage.store.getState().doc.elements.find(e=>e.kind==='text').box,a=document.querySelector('.canvas-area');return{end:r.bottom,left:r.left,dx:r.left-(st.x()+b.x*st.scaleX()),dy:r.top-(st.y()+b.y*st.scaleX()),scroll:a.scrollTop+a.scrollLeft}});[top,low]=await free();
 ok(n+'the line being typed stays above the keyboard',c.end>top&&c.end<=low+2&&c.left>-200&&c.left<400,[c,top,low]);ok(n+'the text box stays on the canvas',near(c.dx,0,2)&&near(c.dy,0,2)&&c.scroll===0,c);
 await p.getByRole('button',{name:'Done'}).tap();await t.w(200);v=await box();ok(n+'the view is back before the keyboard has gone',same(v,v0)&&near(v.x,v0.x,1),[v0,v]);await p.setViewportSize({width:412,height:839});await t.w(400);v=await box();ok(n+'the view is back after typing',same(v,v0)&&near(v.x,v0.x,1)&&near(v.y,v0.y,1),[v0,v]);
 await p.context().close()}}
async function desktop(b){const p=await(await b.newContext({viewport:{width:1280,height:800},colorScheme:'dark',serviceWorkers:'block'})).newPage();p.setDefaultTimeout(5000);await p.goto(B+'?debug#/new/good-things-3');await p.waitForURL(/#\/p\//);await p.waitForSelector('canvas');await p.waitForTimeout(800);const t=await tools(p);const v0=await t.view();await p.mouse.move(500,300);await p.keyboard.down('Control');for(let i=0;i<3;i++)await p.mouse.wheel(0,-100);await p.keyboard.up('Control');await t.w(300);const v=await t.view(),s=await t.st();ok('D Ctrl+scroll zooms at the pointer',s.zoom>2&&near((500-v0.x)/v0.s,(500-v.x)/v.s,3),[s.zoom,v0,v]);await p.mouse.wheel(0,60);await t.w(100);const v2=await t.view();ok('D scroll moves up and down when zoomed',near(v2.y,v.y-60,1),[v,v2]);await p.context().close()}
(async()=>{const b=await chromium.launch();for(const f of [template,freeform,text,desktop].filter(f=>!only||f.name===only))await f(b).catch(e=>{bad++;console.log(f.name,'STOPPED',e.message.split('\n').slice(0,3).join(' '))});await b.close();console.log(bad?bad+' problems':'all good');process.exitCode=bad?1:0})()
