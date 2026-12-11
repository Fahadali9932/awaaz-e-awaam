// Intentionally retired: no model execution, request body processing, or database access.
Deno.serve(()=>new Response(JSON.stringify({error:"Diagnostic endpoint retired."}),{status:410,headers:{"Content-Type":"application/json","Cache-Control":"no-store","X-Content-Type-Options":"nosniff"}}));
