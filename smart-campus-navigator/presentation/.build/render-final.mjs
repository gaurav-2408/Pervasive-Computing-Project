import fs from 'node:fs/promises';
import path from 'node:path';
import { FileBlob, PresentationFile } from '@oai/artifact-tool';
const root='C:/Users/Deepak/Desktop/Codebase/Pervasive-Computing-Project/smart-campus-navigator/presentation';
for(const [name,dir] of [['Campus_Compass_Updated_r4','final-updated'],['Original_Extracted_Slides_r4','final-original']]){
  const pres=await PresentationFile.importPptx(await FileBlob.load(path.join(root,'output',name+'.pptx')));
  const out=path.join(root,'.build',dir);
  await fs.mkdir(out,{recursive:true});
  for(let i=0;i<pres.slides.items.length;i++){
    const blob=await pres.export({slide:pres.slides.items[i],format:'png',scale:1});
    await fs.writeFile(path.join(out,`slide-${i+1}.png`),new Uint8Array(await blob.arrayBuffer()));
    console.log(name,i+1);
  }
}
