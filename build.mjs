import {build} from "esbuild";
import {readFileSync,writeFileSync} from "node:fs";
const read=p=>readFileSync(p,"utf8");
const asset=p=>{
 const ext=p.split(".").pop().toLowerCase(),mime={gif:"image/gif",png:"image/png",svg:"image/svg+xml",woff2:"font/woff2",webp:"image/webp",jpg:"image/jpeg",jpeg:"image/jpeg"}[ext];
 if(!mime)throw Error(p);
 return "data:"+mime+";base64,"+readFileSync(p).toString("base64");
};
const logos=JSON.parse(read("data/logos.json"));
for(const key in logos.images)logos.images[key]=asset("assets/logos/"+logos.images[key]);
const result=await build({entryPoints:["src/main.js"],bundle:true,format:"esm",charset:"utf8",write:false,plugins:[{name:"embed",setup(api){
 api.onLoad({filter:/[\\/]data\.js$/},({path})=>({contents:read(path)
 .replace(/async function loadJson[\s\S]*?export const MAP/,()=> "export const DB="+read("data/universities.json")+",LOGO="+JSON.stringify(logos)+";export const MAP")
 .replace(/new URL\(.*?filename.*?\.href/,"filename")}));
}}]});
const script=result.outputFiles[0].text.replaceAll(/url\(\.\/assets\/(lands|campus)\.png\)/g,"var(--$1)").replaceAll(/<\/script/gi,"<\\/script");
const html=read("index.html").replaceAll(/<link rel="stylesheet" href="\.\/(styles\/[^"]+)"\s*\/>/g,(_,p)=>"<style>"+read(p).replaceAll(/url\(\.\.\/(assets\/[^)]+)\)/g,(_,p)=>"url("+asset(p)+")")+"</style>")
.replace("</head>",()=>"<style>:root{--campus:url("+asset("assets/campus.png")+");--lands:url("+asset("assets/lands.png")+")}</style></head>")
.replace(/<script type="module".*?<\/script>/,()=>'<script type="module">'+script+'</script>');
writeFileSync("CAMPUS-RIFT-V3.html",html);

