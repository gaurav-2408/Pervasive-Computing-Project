import fs from 'node:fs/promises';
import ts from 'typescript';
await fs.mkdir('.test-dist',{recursive:true});
for(const name of ['types','api','navigationMath','deviceLocation','useDetectedLocation','walkwayLabels','useLiveNavigation','useWalkingPace']){
  const source=await fs.readFile(`src/${name}.ts`,'utf8');
  let {outputText}=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}});
  outputText=outputText.replace(/require\("\.\/(.*?)"\)/g,'require("./$1.cjs")');
  await fs.writeFile(`.test-dist/${name}.cjs`,outputText);
}
await import('./navigation.test.mjs');
await import('./congestion.test.mjs');
await import('./location-and-paths.test.mjs');
