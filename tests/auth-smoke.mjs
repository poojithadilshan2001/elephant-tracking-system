import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { chromium } from 'playwright';

const root = process.cwd();
const mime = { '.html':'text/html', '.js':'text/javascript', '.css':'text/css', '.webmanifest':'application/manifest+json', '.svg':'image/svg+xml' };
const server = createServer(async (req, res) => {
  try {
    const url = new URL(req.url, 'http://127.0.0.1');
    const relative = decodeURIComponent(url.pathname === '/' ? '/index.html' : url.pathname);
    const file = path.resolve(root, '.' + relative);
    if (!file.startsWith(root + path.sep)) throw new Error('Invalid path');
    const body = await readFile(file);
    res.writeHead(200, { 'content-type': mime[path.extname(file)] || 'application/octet-stream', 'cache-control':'no-store' });
    res.end(body);
  } catch {
    res.writeHead(404);
    res.end('Not found');
  }
});

const mockSupabaseModule = `
export function createClient() {
  const state = window.__EW_AUTH_MOCK__;
  const listeners = new Set();
  let currentSession = null;
  const emit = (event, session) => {
    currentSession = session;
    for (const listener of listeners) setTimeout(() => listener(event, session), 0);
  };
  const makeSession = (email, metadata = {}) => {
    const user = { id:'qa-resident-001', email, identities:[{identity_id:'qa-identity-001'}], user_metadata:metadata };
    const requestedPortal = metadata.requested_portal || 'villager';
    const role = requestedPortal === 'officer' ? 'officer' : 'villager';
    state.profile = { id:user.id, email, display_name:metadata.display_name || 'QA Resident', role, is_active:true, village_id:null, requested_portal:requestedPortal };
    return { user, access_token:'qa-access-token', refresh_token:'qa-refresh-token', token_type:'bearer', expires_in:3600 };
  };
  return {
    auth: {
      onAuthStateChange(callback) {
        listeners.add(callback);
        setTimeout(() => callback('INITIAL_SESSION', currentSession), 0);
        return { data:{ subscription:{ unsubscribe:()=>listeners.delete(callback) } } };
      },
      async signUp(credentials) {
        state.calls.signUp = credentials;
        if (state.signupError) return { data:{user:null,session:null}, error:{message:state.signupError} };
        const user = { id:'qa-resident-001', email:credentials.email, identities:[{identity_id:'qa-identity-001'}] };
        if (state.confirmEmail) return { data:{user,session:null}, error:null };
        const metadata = credentials.options?.data || {};
        state.accounts = state.accounts || {};
        state.accounts[credentials.email] = metadata;
        const session = makeSession(credentials.email, metadata);
        emit('SIGNED_IN', session);
        return { data:{user:session.user,session}, error:null };
      },
      async signInWithPassword(credentials) {
        state.calls.signIn = credentials;
        if (state.loginError) return { data:{user:null,session:null}, error:{message:state.loginError} };
        const session = makeSession(credentials.email, state.accounts?.[credentials.email] || {});
        emit('SIGNED_IN', session);
        return { data:{user:session.user,session}, error:null };
      },
      async signOut() { emit('SIGNED_OUT', null); return {error:null}; },
      async resetPasswordForEmail(email) { state.calls.resetPasswordForEmail=email; return {error:null}; },
      async getSession() { return {data:{session:currentSession},error:null}; }
    },
    from(table) {
      const villages = [
        {id:'qa-village-001',name:'QA Test Village',district:'Badulla',centroid_latitude:6.98,centroid_longitude:81.05,is_simulated:true},
        {id:'qa-village-002',name:'Minneriya',district:'Polonnaruwa',centroid_latitude:8.039,centroid_longitude:80.9,is_simulated:true},
        {id:'qa-village-003',name:'Giritale',district:'Polonnaruwa',centroid_latitude:8.005,centroid_longitude:80.945,is_simulated:true},
        {id:'qa-village-004',name:'Habarana',district:'Anuradhapura',centroid_latitude:8.0362,centroid_longitude:80.751,is_simulated:true},
        {id:'qa-village-005',name:'Kaudulla',district:'Polonnaruwa',centroid_latitude:8.145,centroid_longitude:80.975,is_simulated:true}
      ];
      const elephants = [
        {id:'qa-elephant-001',local_code:'QA-001',name:'Kiri',sex:'female',estimated_age_years:28,status:'active',is_simulated:true},
        {id:'qa-elephant-002',local_code:'QA-002',name:'Raja',sex:'male',estimated_age_years:32,status:'active',is_simulated:true},
        {id:'qa-elephant-003',local_code:'QA-003',name:'Nila',sex:'female',estimated_age_years:19,status:'active',is_simulated:true},
        {id:'qa-elephant-004',local_code:'QA-004',name:'Dala',sex:'male',estimated_age_years:24,status:'active',is_simulated:true},
        {id:'qa-elephant-005',local_code:'QA-005',name:'Tharu',sex:'female',estimated_age_years:16,status:'active',is_simulated:true}
      ];
      const devices = elephants.map((e,i)=>({id:'qa-device-'+(i+1),device_code:'QA-TAG-'+(i+1),assigned_elephant_id:e.id,status:'active',battery_pct:90-i*7,last_seen_at:new Date().toISOString(),is_simulated:true}));
      const alerts = [{id:'qa-alert-001',alert_type:'village_approach',severity:'medium',title:'[SIMULATION] Test alert',description:'Synthetic alert fixture.',status:'open',latitude:8.04,longitude:80.91,is_simulated:true,created_at:new Date().toISOString()}];
      const messages = [{id:'qa-message-001',target_village_id:villages[0].id,title:'[SIMULATION] Community notice',message:'QA sample notice.',severity:'caution',radius_km:10,is_published:true,is_simulated:true,created_at:new Date().toISOString()}];
      const reports = [{id:'qa-report-001',user_id:null,village_id:villages[0].id,report_type:'elephant_sighting',description:'[SIMULATION] QA sample report.',status:'new',is_simulated:true,created_at:new Date().toISOString()}];
      const telemetry = elephants.flatMap((e,animalIndex)=>Array.from({length:181},(_,i)=>({
        id:'qa-fix-'+animalIndex+'-'+i,elephant_id:e.id,device_id:devices[animalIndex].id,
        recorded_at:new Date(Date.now()-(180-i)*239*60*1000).toISOString(),
        latitude:8.039+animalIndex*0.018+0.002*Math.sin(i*0.12+animalIndex),
        longitude:80.900+animalIndex*0.014+0.003*Math.cos(i*0.12+animalIndex),
        speed_kmh:0.7+(i%7)*0.15,battery_pct:90-animalIndex*8-(i%50)/10,is_simulated:true
      })));
      const byTable = {villages,elephants,devices,alerts,safety_messages:messages,resident_reports:reports,geofences:[],telemetry};
      const query = {
        select(){return query;}, eq(){return query;}, order(){return query;}, limit(){return query;},
        maybeSingle(){return Promise.resolve({data:state.profile,error:null});},
        then(resolve,reject){return Promise.resolve({data:byTable[table]||[],error:null}).then(resolve,reject);}
      };
      return query;
    },
    channel(){return {on(){return this;},subscribe(){return this;}};},
    removeChannel(){return Promise.resolve('ok');}
  };
}
`;

let browser;
try {
  await new Promise((resolve, reject) => server.listen(4173, '127.0.0.1', error => error ? reject(error) : resolve()));
  browser = await chromium.launch({ headless:true, args:['--no-sandbox'] });

  async function openApp({confirmEmail=false, viewport={width:1280,height:900}}={}) {
    const context = await browser.newContext({ viewport, serviceWorkers:'block' });
    await context.addInitScript(({confirmEmail}) => {
      window.__EW_AUTH_MOCK__ = { confirmEmail, signupError:null, loginError:null, profile:null, calls:{} };
      const makeLayer = () => ({
        _map:null,layers:new Set(),
        addTo(map){this._map=map;map.layers.add(this);return this;},
        bindPopup(){return this;},
        remove(){if(this._map)this._map.layers.delete(this);return this;},
        clearLayers(){this.layers.clear();return this;},
        getBounds(){return [[8.0,80.9],[8.2,81.0]];}
      });
      window.L = {
        tileLayer(){return makeLayer();},
        map(id){return {id,layers:new Set(),remove(){this.removed=true;},hasLayer(layer){return this.layers.has(layer);},removeLayer(layer){this.layers.delete(layer);return this;},fitBounds(){return this;},setView(){return this;},invalidateSize(){return this;}}},
        control:{scale(){return makeLayer();}},
        circleMarker(){return makeLayer();},
        polyline(){return makeLayer();},
        circle(){return makeLayer();},
        layerGroup(){return makeLayer();},
        geoJSON(){return makeLayer();}
      };
    }, {confirmEmail});
    const page = await context.newPage();
    const pageErrors = [];
    page.on('pageerror', error => pageErrors.push(error.message));
    await page.route('https://esm.sh/@supabase/supabase-js@2.57.0*', route => route.fulfill({
      status:200, contentType:'application/javascript', body:mockSupabaseModule
    }));
    await page.route('https://fonts.googleapis.com/**', route => route.abort());
    await page.route('https://fonts.gstatic.com/**', route => route.abort());
    await page.route('https://unpkg.com/**', route => route.abort());
    await page.goto('http://127.0.0.1:4173/', {waitUntil:'domcontentloaded'});
    await page.locator('#portalPicker').waitFor({state:'visible'});
    return {context,page,pageErrors};
  }

  async function chooseCommunity(page) {
    await page.locator('[data-portal="villager"]').click();
    await page.locator('#authFormCard').waitFor({state:'visible'});
  }

  async function fillValidSignup(page) {
    await page.locator('#authName').fill('QA Resident');
    await page.locator('#authPhone').fill('771234567');
    await page.locator('#authVillage option[value="QA Test Village"]').waitFor({state:'attached',timeout:5000});
    await page.locator('#authVillage').selectOption('QA Test Village');
    assert.equal(await page.locator('#authDistrict').inputValue(), 'Badulla');
    await page.locator('#authEmail').fill('qa-resident@example.test');
    await page.locator('#authPassword').fill('QA-Strong-Password-2026');
    await page.locator('#authConfirmPassword').fill('QA-Strong-Password-2026');
  }
  async function fillValidDepartmentSignup(page, nic='123456789V') {
    await page.locator('#authName').fill('QA Department User');
    await page.locator('#authPhone').fill('771234567');
    await page.locator('#authNic').fill(nic);
    await page.locator('#authOffice').fill('Jaffna Wildlife Range Office');
    await page.locator('#authOfficeTown').fill('Jaffna');
    await page.locator('#authEmail').fill('qa-dept@example.test');
    await page.locator('#authPassword').fill('QA-Strong-Password-2026');
    await page.locator('#authConfirmPassword').fill('QA-Strong-Password-2026');
  }

  // 0. Department signup creates a full officer workspace account.
  const routeTest = await openApp();
  const deptPage = routeTest.page;
  await deptPage.locator('[data-portal="officer"]').click();
  await deptPage.locator('#authFormCard').waitFor({state:'visible'});
  assert.equal(await deptPage.locator('#signupTab').isVisible(), true, 'Department portal offers Create account');
  assert.equal(await deptPage.locator('#authTabs').isVisible(), true, 'Department portal has the same auth tabs');
  await deptPage.locator('#signupTab').click();
  assert.equal(await deptPage.locator('#departmentFields').isVisible(), true, 'Department details appear for Department signup');
  assert.equal(await deptPage.locator('#villageFields').isVisible(), false, 'Village-specific fields are hidden for Department signup');
  assert.equal(await deptPage.locator('#authNic').getAttribute('required'), '', 'NIC is required for Department signup');
  assert.equal(await deptPage.locator('#authConfirmPassword').getAttribute('placeholder'), 'Re-enter your password');

  await deptPage.locator('#authSubmit').click();
  assert.match(await deptPage.locator('#authFeedback').innerText(), /Enter your full name/i);
  await fillValidDepartmentSignup(deptPage, '123456789');
  await deptPage.locator('#authSubmit').click();
  assert.match(await deptPage.locator('#authFeedback').innerText(), /valid Sri Lankan NIC/i);
  await fillValidDepartmentSignup(deptPage, '123456789V');
  await deptPage.locator('#authSubmit').click();
  await deptPage.locator('#appView').waitFor({state:'visible',timeout:10000});
  const deptSignup = await deptPage.evaluate(() => window.__EW_AUTH_MOCK__.calls.signUp);
  assert.equal(deptSignup.email, 'qa-dept@example.test');
  assert.equal(deptSignup.options.data.requested_portal, 'officer');
  assert.equal(deptSignup.options.data.contact_phone, '+94771234567');
  assert.equal(deptSignup.options.data.nic_number, '123456789V');
  assert.equal(deptSignup.options.data.department_name, 'Department of Wildlife Conservation');
  assert.equal(deptSignup.options.data.office_name, 'Jaffna Wildlife Range Office');
  assert.equal(deptSignup.options.data.office_town, 'Jaffna');
  assert.equal((await deptPage.locator('#topPortalName').innerText()).toLowerCase(), 'wildlife department');
  assert.equal(await deptPage.locator('#userRoleMini').innerText(), 'officer');
  await deptPage.locator('[data-page="elephants"]').first().click();
  assert.equal(await deptPage.locator('[data-action="add-elephant"]').count(), 1, 'Department officers can add elephant records');
  assert.equal(routeTest.pageErrors.length, 0, 'No uncaught browser errors during Department signup');

  // Department users can sign out and sign back into the Department portal.
  await deptPage.locator('#topSignOut').click();
  await deptPage.locator('#portalPicker').waitFor({state:'visible'});
  await deptPage.locator('[data-portal="officer"]').click();
  await deptPage.locator('#authEmail').fill('qa-dept@example.test');
  await deptPage.locator('#authPassword').fill('QA-Strong-Password-2026');
  await deptPage.locator('#authSubmit').click();
  await deptPage.locator('#appView').waitFor({state:'visible',timeout:10000});
  assert.equal((await deptPage.locator('#topPortalName').innerText()).toLowerCase(), 'wildlife department');
  await routeTest.context.close();

  // 1. Desktop portal -> signup/login mode changes -> immediate signup -> dashboard.
  const desktop = await openApp();
  const {page} = desktop;
  await chooseCommunity(page);
  assert.equal(await page.locator('#signupTab').isVisible(), true);
  await page.locator('#signupTab').click();
  assert.equal(await page.locator('#authSubmit').innerText(), 'Create account');
  assert.equal(await page.locator('#signupFields').isVisible(), true);
  assert.equal(await page.locator('#authEmail').inputValue(), '', 'Signup starts with a blank email field');
  assert.equal(await page.locator('#authPassword').inputValue(), '', 'Signup starts with a blank password field');

  await page.locator('#authName').fill('This value must clear');
  await page.locator('[data-auth-mode="login"]').click();
  assert.equal(await page.locator('#authSubmit').innerText(), 'Sign in');
  assert.equal(await page.locator('#signupFields').isVisible(), false);
  assert.equal(await page.locator('#authName').inputValue(), '');
  assert.equal(await page.locator('#authEmail').inputValue(), '', 'Switching modes clears the email field');
  assert.equal(await page.locator('#authPassword').inputValue(), '', 'Switching modes clears the password field');
  await page.locator('[data-auth-mode="signup"]').click();
  assert.equal(await page.locator('#authSubmit').innerText(), 'Create account');

  await page.locator('#authSubmit').click();
  assert.match(await page.locator('#authFeedback').innerText(), /Enter your full name/i);
  await fillValidSignup(page);
  await page.locator('#authSubmit').click();
  await page.locator('#appView').waitFor({state:'visible',timeout:10000});
  const signupCall = await page.evaluate(() => window.__EW_AUTH_MOCK__.calls.signUp);
  assert.equal(signupCall.email, 'qa-resident@example.test');
  assert.equal(signupCall.options.data.display_name, 'QA Resident');
  assert.equal(signupCall.options.data.contact_phone, '+94771234567');
  assert.equal(signupCall.options.data.requested_portal, 'villager');
  assert.equal(signupCall.options.data.village_name, 'QA Test Village');
  assert.equal(signupCall.options.data.district, 'Badulla');
  assert.ok(await page.locator('[data-page="map"]').count() >= 1, 'Village users have access to the community map');
  assert.ok(await page.locator('[data-page="elephants"]').count() >= 1, 'Village users have access to elephant profiles');
  assert.ok(await page.locator('[data-page="tracking"]').count() >= 1, 'Village users have access to movement history');
  await page.route('https://router.project-osrm.org/**', route => route.fulfill({
    status:200,contentType:'application/json',
    body:JSON.stringify({code:'Ok',routes:[{distance:12840,duration:1740,geometry:{type:'LineString',coordinates:[[80.900,8.039],[80.907,8.044],[80.914,8.050]]}}]})
  }));
  await page.locator('[data-page="map"]').first().click();
  assert.equal(await page.locator('#communityMap').isVisible(), true, 'Community map page renders');
  assert.equal(await page.locator('#routeElephant option').count(), 6, 'Animal route options come from Supabase records');
  assert.equal(await page.locator('#routeVillage option').count(), 6, 'Village route options come from Supabase records');
  await page.locator('#routeElephant').selectOption('qa-elephant-001');
  await page.locator('#routeVillage').selectOption('qa-village-002');
  await page.locator('[data-action="roadRoute"]').click();
  await page.waitForFunction(()=>document.querySelector('#routeStatus')?.textContent.includes('Approximate road distance'),null,{timeout:5000});
  assert.match(await page.locator('#routeStatus').innerText(),/12\.84 km/, 'Road routing displays the returned road distance');
  await page.locator('[data-page="tracking"]').first().click();
  assert.equal(await page.locator('#trackingMap').isVisible(), true, 'Community tracking page renders');
  assert.equal(await page.locator('#trackAnimal option').count(), 6, 'Tracking selector includes all sample elephants');
  assert.equal(await page.locator('#trackRange').inputValue(), '720', 'Community tracking defaults to 30 days');
  await page.locator('#trackAnimal').selectOption('qa-elephant-001');
  await page.locator('[data-action="loadTrack"]').click();
  await page.waitForTimeout(150);
  console.log('[tracking diagnostic]', JSON.stringify({
    summary: await page.locator('#trackSummary').innerText(),
    selected: await page.locator('#trackAnimal').inputValue(),
    range: await page.locator('#trackRange').inputValue(),
    pageErrors: desktop.pageErrors
  }));
  await page.waitForFunction(()=>document.querySelector('#trackSummary')?.textContent.includes('181'),null,{timeout:5000});
  assert.match(await page.locator('#trackSummary').innerText(),/181/, 'Thirty-day history contains 181 GPS fixes');
  assert.match(await page.locator('#trackSummary').innerText(),/km/, 'Thirty-day history calculates a distance estimate');
  assert.equal(desktop.pageErrors.length, 0, 'No uncaught browser errors during signup');
  await page.locator('#topSignOut').click();
  await page.locator('#portalPicker').waitFor({state:'visible'});

  // 2. Password reset must ask for an address and never reuse the login field silently.
  await chooseCommunity(page);
  await page.locator('#forgotPassword').click();
  assert.equal(await page.locator('#resetIdentifier').inputValue(), '', 'Reset email field starts blank');
  await page.locator('[data-action="sendReset"]').click();
  assert.equal(await page.locator('#resetIdentifier').isVisible(), true, 'Invalid reset request keeps the dialog open');
  assert.equal(await page.evaluate(() => window.__EW_AUTH_MOCK__.calls.resetPasswordForEmail), undefined, 'No reset email is sent without a valid address');
  await page.locator('#resetIdentifier').fill('qa-resident@example.test');
  await page.locator('[data-action="sendReset"]').click();
  await page.locator('#resetIdentifier').waitFor({state:'detached'});
  assert.equal(await page.evaluate(() => window.__EW_AUTH_MOCK__.calls.resetPasswordForEmail), 'qa-resident@example.test');

  // 3. Login submits the email/password pair and opens the application.
  await page.evaluate(() => { window.__EW_AUTH_MOCK__.loginError = 'Invalid login credentials'; });
  await page.locator('#authEmail').fill('qa-resident@example.test');
  await page.locator('#authPassword').fill('Wrong-password-2026');
  await page.locator('#authSubmit').click();
  await page.locator('#authFeedback').waitFor({state:'visible'});
  assert.match(await page.locator('#authFeedback').innerText(), /email address or password is incorrect/i);
  assert.equal(await page.locator('#appView').isVisible(), false);
  await page.evaluate(() => { window.__EW_AUTH_MOCK__.loginError = null; });
  await page.locator('#authPassword').fill('QA-Strong-Password-2026');
  await page.locator('#authSubmit').click();
  await page.locator('#appView').waitFor({state:'visible',timeout:10000});
  const loginCall = await page.evaluate(() => window.__EW_AUTH_MOCK__.calls.signIn);
  assert.equal(loginCall.email, 'qa-resident@example.test');
  assert.equal(loginCall.password, 'QA-Strong-Password-2026');
  assert.equal(desktop.pageErrors.length, 0, 'No uncaught browser errors during login');
  await desktop.context.close();

  // 4. Confirm-email ON must produce a clear actionable state, not a false login.
  const confirmation = await openApp({confirmEmail:true});
  await chooseCommunity(confirmation.page);
  await confirmation.page.locator('#signupTab').click();
  await fillValidSignup(confirmation.page);
  await confirmation.page.locator('#authSubmit').click();
  await confirmation.page.locator('#authFeedback').waitFor({state:'visible'});
  assert.match(await confirmation.page.locator('#authFeedback').innerText(), /Confirm email is still ON/i);
  assert.equal(await confirmation.page.locator('#appView').isVisible(), false);
  assert.equal(confirmation.pageErrors.length, 0, 'No uncaught browser errors in confirmation-required state');
  await confirmation.context.close();

  // 5. Mobile layout: authentication controls must fit without horizontal overflow.
  const mobile = await openApp({viewport:{width:390,height:844}});
  await mobile.page.locator('[data-portal="officer"]').click();
  await mobile.page.locator('#signupTab').click();
  assert.equal(await mobile.page.locator('#departmentFields').isVisible(), true, 'Department fields fit on mobile');
  const layout = await mobile.page.evaluate(() => ({
    viewport:window.innerWidth,
    documentWidth:document.documentElement.scrollWidth,
    submitVisible:!!document.querySelector('#authSubmit') && document.querySelector('#authSubmit').getBoundingClientRect().width>0
  }));
  assert.ok(layout.submitVisible, 'Mobile submit button is visible');
  assert.ok(layout.documentWidth <= layout.viewport, `No horizontal overflow: ${JSON.stringify(layout)}`);
  assert.equal(mobile.pageErrors.length, 0, 'No uncaught browser errors on mobile');
  await mobile.context.close();

  // 6. Tablet layout must not create horizontal overflow or hide the primary action.
  const tablet = await openApp({viewport:{width:820,height:900}});
  await chooseCommunity(tablet.page);
  await tablet.page.locator('#signupTab').click();
  assert.equal(await tablet.page.locator('#villageFields').isVisible(), true, 'Village fields fit on tablet');
  const tabletLayout = await tablet.page.evaluate(() => ({viewport:innerWidth,documentWidth:document.documentElement.scrollWidth,button:document.querySelector('#authSubmit').getBoundingClientRect().toJSON()}));
  assert.ok(tabletLayout.documentWidth <= tabletLayout.viewport, `Tablet has no horizontal overflow: ${JSON.stringify(tabletLayout)}`);
  assert.ok(tabletLayout.button.width > 0 && tabletLayout.button.height > 0, 'Tablet primary action is visible');
  assert.equal(tablet.pageErrors.length, 0, 'No uncaught browser errors on tablet');
  await tablet.context.close();

  console.log('APP QA PASS: Department officer signup, Community signup, DB-backed village selection, community map/animal/tracking screens, 30-day selection, auth validation, reset and confirmation handling, responsive layout, and no uncaught browser errors.');
} finally {
  if (browser) await browser.close();
  await new Promise(resolve => server.close(resolve));
}
