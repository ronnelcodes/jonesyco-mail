// On the public pages, the logo opens the dashboard for someone who is signed in, and the homepage for everyone else.
fetch('/api/session').then(r=>r.json()).then(v=>{if(v.signedIn)document.querySelectorAll('[data-home]').forEach(a=>{a.href='/app';a.setAttribute('aria-label','JonesyCo Mail dashboard')})}).catch(()=>{});
