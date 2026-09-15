import fs from 'node:fs/promises';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { Presentation, PresentationFile } from '@oai/artifact-tool';
import sharp from 'sharp';

const root = 'C:/Users/Deepak/Desktop/Codebase/Pervasive-Computing-Project/smart-campus-navigator/presentation';
const build = path.join(root, '.build');
const output = path.join(root, 'output');
const skill = 'C:/Users/Deepak/.codex/plugins/cache/openai-primary-runtime/presentations/26.904.11930/skills/presentations';
const runtime = 'C:/Users/Deepak/.cache/codex-runtimes/codex-primary-runtime/dependencies';
process.env.RUNTIME_NODE_MODULES = path.join(runtime, 'node/node_modules');
const { resolvePresentationFont, finalizePresentation } = await import(pathToFileURL(path.join(skill, 'container_tools/artifact_tool_utils.mjs')).href);
const font = resolvePresentationFont({ fontFamily: 'Arial' });
const collage = new Uint8Array(await fs.readFile('C:/Users/Deepak/AppData/Local/Temp/codex-clipboard-32889b0e-4fc4-4e16-a303-a65475540d00.png'));
const app = new Uint8Array(await fs.readFile(path.join(build, 'app-navigation.png')));
const W = 1500, H = 990;
const revision = 'r4';
const panels = [[6,5,502,330],[516,5,503,330],[1028,5,502,330],[6,346,502,332],[516,346,503,332],[1028,346,502,332],[6,689,502,325],[516,689,503,325],[1028,689,502,325]];
const assetCrops = new Map();
for(const [kind,bytes,boxes] of [['source',collage,[...panels,[29,9,163,49],[6,185,502,127],[835,158,172,168],[1348,729,182,188]]],['app',app,[[404,318,384,581],[101,682,286,307]]]]) {
  for(const box of boxes){
    const [left,top,width,height]=box;
    assetCrops.set(`${kind}:${box.join(',')}`,new Uint8Array(await sharp(bytes).extract({left,top,width,height}).png().toBuffer()));
  }
}
const C = { navy: '#003F7F', ink: '#002B65', blue: '#087BEE', green: '#00985C', orange: '#F2A400', purple: '#7045E8', red: '#FF5949', paleBlue: '#E8F4FF', paleGreen: '#E7F6E7', grey: '#597085', white: '#FFFFFF', line: '#B6CDE4' };
let id = 0;
function shape(s, geo, x, y, w, h, fill = 'none', line = 'none', lw = 0) {
  return s.shapes.add({ name: `shape-${++id}`, geometry: geo, position: { left: x, top: y, width: w, height: h }, fill, line: { fill: line, width: lw, style: 'solid' } });
}
function text(s, value, x, y, w, h, size = 29, bold = false, color = C.ink, alignment = 'left') {
  const t = shape(s, 'textbox', x, y, w, h);
  t.text = value;
  t.text.style = { typeface: font, fontSize: size, bold, color, alignment, verticalAlignment: 'top', autoFit: 'none', wrap: 'square', insets: { left: 0, top: 0, right: 0, bottom: 0 } };
  return t;
}
function cropImage(s, bytes, sourceW, sourceH, box, target, alt) {
  const [x,y,w,h] = box, [left,top,width,height] = target;
  return s.images.add({ blob: assetCrops.get(`${bytes===collage?'source':'app'}:${box.join(',')}`), contentType: 'image/png', alt, fit: 'cover', position: { left,top,width,height } });
}
function sourceCrop(s, box, target, alt) { return cropImage(s, collage, 1536,1024,box,target,alt); }
function appCrop(s, box, target, alt) { return cropImage(s, app,813,1371,box,target,alt); }
function slide(p, number, title) {
  const s=p.slides.add(); s.background.fill = '#FCFDFF';
  shape(s,'rect',0,0,W,110,C.navy);
  text(s,`${number}.  ${title}`,48,30,1260,63,48,true,C.white);
  text(s,'BITS Pilani',1300,25,155,35,27,true,C.white,'right');
  text(s,'Goa Campus',1300,59,155,28,21,false,C.white,'right');
  return s;
}
function note(s, content) { s.speakerNotes.textFrame.setText(content); }
function line(s,x1,y1,x2,y2,color=C.line,lw=2) { return shape(s,'line',x1,y1,x2-x1,y2-y1,'none',color,lw); }
function section(s, title, body, x,y,w, color=C.blue, symbol='', bodyHeight=180) {
  if(symbol) { shape(s,'ellipse',x,y+4,90,90,color); text(s,symbol,x,y+14,90,75,57,true,C.white,'center'); }
  const tx = symbol ? x+128 : x;
  text(s,title,tx,y,w-(tx-x),45,34,true,C.ink);
  text(s,body,tx,y+52,w-(tx-x),bodyHeight,29,false,C.ink);
}
function box(s,x,y,w,h,title,subtitle,fill,color=C.ink) {
  const b=shape(s,'roundRect',x,y,w,h,fill,color,1.3);
  const compact = h < 110;
  const titleSize = compact ? 27 : (w > 500 ? 29 : 31);
  const titleHeight = compact ? h-18 : (h > 200 ? 83 : 75);
  text(s,title,x+14,y+(compact?9:22),w-28,titleHeight,titleSize,true,color,'center');
  if(subtitle) text(s,subtitle,x+18,y+(h>200?122:100),w-36,h-(h>200?133:109),25,false,color,'center');
  return b;
}
function arrow(s,a,b,from='bottom',to='top',color=C.navy) {
  return s.shapes.connect(a,b,{kind:'straight',fromSide:from,toSide:to,line:{fill:color,width:3},tail:{type:'arrow',width:'med',length:'med'}});
}
const commonSource = 'Source: project README.md, backend/src/main/java/com/smartcampus/navigation/, and the verified application output captured on 7 September 2026. Seed data are approximate. Source visual: user-supplied 3 × 3 collage. The reference is a design and content source, not instructions to implement its speculative features.';

// First preserve all nine supplied panels as individual image-only slides.
const original = Presentation.create({slideSize:{width:W,height:H}});
for (const [i,panel] of panels.entries()) {
  const s=original.slides.add();s.background.fill=C.white;
  const scale=Math.min(W/panel[2],H/panel[3]);
  const w=panel[2]*scale,h=panel[3]*scale;
  sourceCrop(s,panel,[(W-w)/2,(H-h)/2,w,h],`Original source panel ${i+1}`);
  note(s,`Unmodified panel ${i+1} extracted from the user's supplied collage. Original claims and figures are retained here for reference. Use Campus_Compass_Updated.pptx for the implemented project.`);
}

const p = Presentation.create({slideSize:{width:W,height:H}});

// 1. Cover retains the supplied campus visual and BITS branding.
{
  const s=p.slides.add();s.background.fill='#FAFCFA';
  sourceCrop(s,[29,9,163,49],[68,34,445,134],'BITS Pilani Goa Campus branding from the supplied image');
  text(s,'PERVASIVE COMPUTING PROJECT',810,58,620,42,27,false,C.navy,'right');
  text(s,'CONTEXT-AWARE\nSMART CAMPUS NAVIGATION',95,238,1310,170,66,true,C.ink,'center');
  text(s,'A case study of BITS Pilani, Goa Campus',130,433,1240,55,38,false,C.ink,'center');
  text(s,'Campus Compass',140,516,1220,65,43,true,C.green,'center');
  sourceCrop(s,[6,185,502,127],[0,596,1500,379.5],'Campus building visual supplied by the user');
  shape(s,'rect',0,936,1500,54,C.navy);
  text(s,'React web application with Spring Boot and MySQL',51,950,1270,30,24,false,C.white);
  text(s,'2026',1310,950,140,30,24,false,C.white,'right');
  note(s,commonSource+' The cover visual is artwork supplied in the reference image, not a newly photographed campus image.');
}
// 2. Problem statement.
{
  const s=slide(p,2,'Problem Statement');
  section(s,'The challenge','Students need to choose a campus walk and arrive at their next class on time.',60,166,905,C.red,'?');
  section(s,'Limits of distance-only routing','A short path can take longer when congested. Distance alone does not account for class start times or blocked connections.',60,396,905,C.orange,'!');
  section(s,'Our goal','Recommend a feasible walk using the timetable, campus time and simulated path conditions. Show when the student should leave.',60,669,905,C.green,'✓');
  shape(s,'roundRect',1030,165,412,219,C.paleBlue,C.line,1);
  text(s,'A longer walk can\ntake less time.',1060,205,350,115,39,false,C.ink,'center');
  sourceCrop(s,[835,158,172,168],[1030,425,412,403],'Campus visual from the supplied problem-statement panel');
  text(s,'Local demonstration using\napproximate campus data',1025,855,422,77,24,false,C.grey,'center');
  note(s,commonSource+' Avoiding high congestion changes the baseline route from 400 m / 7.9 min to 480 m / 6 min.');
}
// 3. System overview, following the reference's editable flow diagram.
{
  const s=slide(p,3,'System Overview');
  text(s,'The web app combines campus context with a student’s next class.',65,150,1370,80,34,false);
  const configs=[['Current\nlocation','Manual selection',C.paleGreen,C.green],['Campus\ntime','IST or test time',C.paleBlue,C.blue],['Weekly\ntimetable','Student ID 1','#F0EAFE',C.purple],['Campus\ngraph','18 locations\n30 paths','#FFF0E2','#EF7B2D'],['Path\nconditions','Blocked status\nCongestion','#FFF6DE',C.orange]];
  const nodes=configs.map((v,i)=>box(s,65+i*283,270,238,220,v[0],v[1],v[2],v[3]));
  const engine=box(s,467,625,570,163,'ContextEngine + NavigationService','Weighted Dijkstra routing',C.paleBlue,C.navy);
  nodes.forEach((n,i)=>line(s,184+i*283,490,184+i*283,555,C.navy,3));
  line(s,184,555,1316,555,C.navy,3);
  const feed=shape(s,'rect',748,554,4,2,'none');
  arrow(s,feed,engine);
  const out=box(s,1070,625,365,163,'Route + leave time','Dashboard recommendation','#FFEAE6',C.red);
  arrow(s,engine,out,'right','left');
  text(s,'Conditions are simulated. The MVP displays departure advice in the app.',100,886,1300,62,29,false,C.grey,'center');
  note(s,commonSource+' There is no real crowd sensing, weather input, indoor positioning, or push notification service in this MVP.');
}
// 4. Methodology.
{
  const s=slide(p,4,'Methodology');
  const steps=[['Capture context','Read the selected location, campus time, timetable and saved path conditions.'],['Determine the destination','Use a manually selected destination or the next upcoming weekly class.'],['Find a feasible route','Remove blocked edges and run Dijkstra on the bidirectional campus graph.'],['Apply the selected scoring mode','Compare shortest distance, fastest time and context-aware cost. Urgency increases the time weight.'],['Recommend departure','Show route stops, distance and ETA. Subtract travel time and a 3-minute safety buffer from class start.']];
  const colors=[C.blue,C.green,'#F28A00',C.purple,C.red];
  steps.forEach(([heading,body],i)=>{const y=158+i*159;shape(s,'ellipse',83,y+5,94,94,colors[i]);text(s,String(i+1),83,y+17,94,76,57,true,C.white,'center');text(s,heading,225,y,1200,48,35,true);text(s,body,225,y+56,1200,90,29);if(i<4)line(s,225,y+140,1430,y+140);});
  note(s,commonSource+' Routing source: algorithm/DijkstraRouter.java. Non-urgent weights are 0.55 distance and 0.45 time. Urgent weights are 0.20 and 0.80. Urgency applies when the next class matches the destination and starts within 30 minutes.');
}
// 5. Replace the illustrative map with the actual Leaflet output.
{
  const s=slide(p,5,'BITS Goa Campus Map (Graph Model)');
  appCrop(s,[404,318,384,581],[53,154,516,780],'Actual Leaflet campus map with seeded markers and paths');
  text(s,'18 locations and 30 bidirectional paths',616,160,820,61,36,true);
  text(s,'Locations in the implemented dataset',616,236,820,47,29,true,C.navy);
  const names=['Library and B-Dome','LT-1, LT-2, LT-3 and LT-4','A-Wing and C-Wing','SAC and Workshop','Auditorium and Medical Centre','Main Gate','Hostel A and Hostel B','AH Mess and Campus Café','Computer Centre'];
  names.forEach((n,i)=>{text(s,String(i+1).padStart(2,'0'),623,310+i*53,55,39,26,true,C.navy);text(s,n,700,307+i*53,714,42,29);});
  text(s,'Every path stores distance, base walking time, blocked status and congestion level.',616,823,808,87,29,false,C.navy);
  text(s,'Approximate coordinates and schematic connections. Map tiles © OpenStreetMap contributors.',60,944,1375,31,22,false,C.grey);
  note(s,commonSource+' Map screenshot: localhost Campus Compass navigation screen, simulated Monday 7 September 2026 at 13:42 IST. OpenStreetMap attribution is retained in the screenshot and on the slide. Graph measurements are approximate and not surveyed walking geometry.');
}
// 6. Actual output and arithmetic in editable text.
{
  const s=slide(p,6,'Example Navigation');
  shape(s,'roundRect',55,161,722,257,C.paleBlue,'#94CAE9',1.4);
  text(s,'Input context',83,184,640,48,36,true);
  text(s,'Current location: Library\nSimulated time: Monday, 1:42 PM IST\nNext class: Operating Systems\nDestination: LT-3 at 2:00 PM',83,244,658,163,29);
  shape(s,'roundRect',55,453,722,390,C.paleGreen,'#90CB99',1.4);
  text(s,'Recommended output',83,476,650,48,36,true);
  text(s,'Library → C-Wing → LT-3',83,547,650,56,36,true);
  text(s,'Distance: 480 m\nEstimated walk: 6 minutes\nSafety buffer: 3 minutes',83,623,650,133,31);
  text(s,'Leave by 1:51 PM',83,765,650,55,40,true,C.green);
  appCrop(s,[101,682,286,307],[839,161,590,634],'Actual next-class card from Campus Compass');
  text(s,'Actual application output\nwith the seeded demonstration timetable',834,822,600,88,26,false,C.grey,'center');
  text(s,'Departure = 2:00 PM − 6 minutes − 3 minutes = 1:51 PM',58,923,1375,44,30,true,C.navy,'center');
  note(s,commonSource+' API: GET /api/context/recommendation/1?currentLocationId=1&at=2026-09-07T13:42:00%2B05:30. Result: destination LT-3, route Library/C-Wing/LT-3, distance 480 m, ETA 6.0 min, leave time 13:51 IST, status WAIT. Source output JSON is in the private presentation build folder.');
}
// 7. Match the supplied architecture using native editable objects.
{
  const s=slide(p,7,'System Architecture');
  const front=shape(s,'roundRect',80,158,1340,204,'#E3F3FF','#63B3E4',1.5);
  text(s,'Frontend (React + TypeScript)',115,177,1270,43,34,true,C.navy,'center');
  ['Navigation + Leaflet map','My Schedule','Campus Locations','Context Simulator'].forEach((n,i)=>box(s,115+i*326,237,293, ninety(),n,'','#F2FAFF','#599BBE'));
  const back=shape(s,'roundRect',80,451,1340,210,'#E5F5E2','#6FC875',1.5);
  text(s,'Backend (Java 17 + Spring Boot)',115,469,1270,44,34,true,C.navy,'center');
  ['NavigationService\nDijkstraRouter','ContextEngine','ScheduleService','CampusService'].forEach((n,i)=>box(s,115+i*326,532,293, ninety(),n,'','#F5FCF2','#77AC6D'));
  const db=shape(s,'roundRect',80,749,1340,164,'#F0EAFF','#AB92EE',1.5);
  text(s,'Database (MySQL)',115,768,1270,43,34,true,C.navy,'center');
  text(s,'students          locations          campus_edges          schedules',128,834,1244,46,31,false,C.ink,'center');
  arrow(s,front,back);arrow(s,back,db);
  text(s,'REST APIs returning JSON',850,389,520,40,25,false,C.grey,'right');
  text(s,'Spring Data JPA',850,691,520,40,25,false,C.grey,'right');
  text(s,'Optional local demo profile uses H2. Authentication is outside this MVP.',92,942,1318,34,24,false,C.grey,'center');
  note(s,commonSource+' Implemented REST endpoints and layered packages follow the project README. H2 provides an optional demonstration profile. Notifications are an in-app recommendation card, not a separate notification service.');
}
function ninety(){return 99;}
// 8. Editable table uses measured API output rather than qualitative claims.
{
  const s=slide(p,8,'Evaluation');
  text(s,'Library to LT-3 with high congestion on B-Dome ↔ LT-3',56,151,1388,58,34);
  const values=[['Metric','SHORTEST','FASTEST','CONTEXT_AWARE'],['Selected path','Via B-Dome','Via C-Wing','Via C-Wing'],['Distance','400 m','480 m','480 m'],['Estimated walk','7.9 min','6.0 min','6.0 min'],['Cost minimized','Distance','Congestion-adjusted\ntravel time','Distance + time +\ncongestion penalty'],['Schedule urgency','No','No','Higher time weight\nwithin 30 minutes'],['Blocked paths','Always excluded','Always excluded','Always excluded']];
  const table=s.tables.add({rows:values.length,columns:4,left:56,top:233,width:1388,height:551,columnWidths:[314,326,326,422],values});
  table.borders.assign({fill:'#AFC5DC',width:1.2,style:'solid'});
  for(let r=0;r<values.length;r++)for(let c=0;c<4;c++){
    const cell=table.getCell(r,c);cell.fill=r===0?(c===3?'#C8ECC7':'#DCEFFF'):(c===3?'#E6F5E3':'#FFFFFF');
    cell.text.style={typeface:font,fontSize:r===0?26:27,bold:r===0||c===0,color:C.ink,alignment:c===0?'left':'center',verticalAlignment:'middle',autoFit:'none'};
  }
  text(s,'This scenario saves 1.9 minutes for 80 m of extra walking.',70,821,1360,57,36,true,C.green,'center');
  text(s,'Changing B-Dome ↔ LT-3 to LOW makes the smart route 400 m / 5.1 min.',70,901,1360,46,29,false,C.navy,'center');
  note(s,commonSource+' Evaluation values come from seeded graph API output. Saving = 7.9 - 6.0 = 1.9 min. Additional distance = 480 - 400 = 80 m. This example is not a user study or a general performance benchmark. All modes exclude blocked edges. FASTEST already models congestion in its ETA; CONTEXT_AWARE additionally applies weighted distance, congestion penalties and schedule urgency.');
}
// 9. Future work remains distinct from the implemented outcome.
{
  const s=slide(p,9,'Future Work & Conclusion');
  section(s,'Future work','Surveyed footpaths and real campus schedules\nIndoor positioning using Wi-Fi, BLE or UWB\nLive crowd sensing and blocked-path detection\nAuthentication and administrator access\nPush notifications and timetable integration',60,176,965,C.blue,'+',320);
  sourceCrop(s,[1348,729,182,188],[1090,176,348,360],'Campus artwork from the supplied conclusion panel');
  section(s,'Conclusion','The implemented web app combines route selection with a weekly timetable and simulated conditions. It demonstrates how a longer path can reduce travel time and gives a calculated departure recommendation.',60,602,1380,C.green,'✓');
  text(s,'Working MVP: navigation, schedule editing, campus directory and context simulation',186,855,1244,77,32,true,C.navy);
  note(s,commonSource+' Implemented and verified: 18 backend automated tests, production frontend build, and HTTP checks against H2 and MySQL. Real positioning, crowd sensing, weather, ML, live timetable feeds and authentication are not implemented. The previous full Docker build was blocked by local disk capacity, not a demonstrated deployment result.');
}

async function saveAndValidate(pres,name,nativeTableSlides=[]){
  const candidatePath=path.join(build,`${name}-${revision}-draft.pptx`);
  await (await PresentationFile.exportPptx(pres)).save(candidatePath);
  console.log('Exported',name);
  const finalPath=path.join(output,`${name}_${revision}.pptx`);
  await finalizePresentation({workspaceDir:root,candidatePath,finalPath,explicitTotalSlideCount:9,
    pythonExecutable:path.join(runtime,'python/python.exe'),
    integrityValidatorPath:path.join(skill,'container_tools/inspect_presentation_package_integrity.py'),
    layoutValidatorPath:path.join(skill,'container_tools/inspect_presentation_layout_geometry.py'),
    layoutArgs:['--expected-slide-size-emu',`${W*9525},${H*9525}`,'--validate-heading-fit',...nativeTableSlides.flatMap(n=>['--require-native-table-slide',String(n)])],
    requiredNativeTableOwnerSlides:nativeTableSlides,requiredNativeChartOwnerSlides:[],
    fontPolicy:name==='Campus_Compass_Updated'?{basis:'design',families:[font]}:undefined,
    verifyArtifactToolImport:true,receiptPath:path.join(build,`${name}-${revision}.validation.json`)});
  console.log('Validated',finalPath);
}
await saveAndValidate(original,'Original_Extracted_Slides');
await saveAndValidate(p,'Campus_Compass_Updated',[8]);
await fs.mkdir(path.join(build,'updated-preview'),{recursive:true});
for(let i=0;i<9;i++){
  const preview=await p.export({slide:p.slides.items[i],format:'png',scale:1});
  await fs.writeFile(path.join(build,'updated-preview',`slide-${i+1}.png`),new Uint8Array(await preview.arrayBuffer()));
  await fs.writeFile(path.join(root,'extracted-images',`slide-${String(i+1).padStart(2,'0')}.png`),assetCrops.get(`source:${panels[i].join(',')}`));
  console.log('Rendered slide',i+1);
}
await fs.writeFile(path.join(build,'updated-proto.json'),JSON.stringify(p.toProto()));
console.log('Complete');
