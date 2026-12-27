import {readFileSync} from "node:fs";
import {resolve} from "node:path";

// The shell must resolve routes and organize panels even when the network
// fails to deliver an individual script. Inline the two small, first-party
// runtime dependencies at their original script order, not as a second copy.
// Source JS remains available for the offline manifest and source QA.
export function inlineWorkspaceRuntime(html, publicRoot) {
  for (const name of ["workspace-layout.js","workspace-navigation.js"]) {
    const escaped=name.replaceAll(".","\\.");
    const tag=new RegExp('<script\\s+src=["\']/'+escaped+'(?:\\?[^"\']*)?["\']\\s*>\\s*</script>','gi');
    html=html.replace(tag,()=>{
      const js=readFileSync(resolve(publicRoot,name),"utf8");
      if(/<\/script/i.test(js))throw new Error("Unsupported inline script terminator: "+name);
      return '<script data-ary-release-runtime="'+name+'">\n'+js+'\n</script>';
    });
  }
  return html;
}
