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
    state.profile = { id:user.id, email, display_name:metadata.display_name || 'QA Resident', role:'villager', is_active:true, village_id:null, requested_portal:'villager' };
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
        const session = makeSession(credentials.email, credentials.options?.data || {});
        emit('SIGNED_IN', session);
        return { data:{user:session.user,session}, error:null };
      },
      async signInWithPassword(credentials) {
        state.calls.signIn = credentials;
        if (state.loginError) return { data:{user:null,session:null}, error:{message:state.loginError} };
        const session = makeSession(credentials.email, {});
        emit('SIGNED_IN', session);
        return { data:{user:session.user,session}, error:null };
      },
      async signOut() { emit('SIGNED_OUT', null); return {error:null}; },
      async resetPasswordForEmail(email) { state.calls.resetPasswordForEmail=email; return {error:null}; },
      async getSession() { return {data:{session:currentSession},error:null}; }
    },
    from(table) {
      const query = {
        select(){return query;}, eq(){return query;}, order(){return query;}, limit(){return query;},
        maybeSingle(){return Promise.resolve({data:state.profile,error:null});},
        then(resolve,reject){return Promise.resolve({data:[],error:null}).then(resolve,reject);}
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
    const context = await browser.newContext({ viewport });
    await context.addInitScript(({confirmEmail}) => {
      window.__EW_AUTH_MOCK__ = { confirmEmail, signupError:null, loginError:null, profile:null, calls:{} };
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
    await page.locator('#authVillage').fill('QA Test Village');
    await page.locator('#authDistrict').fill('Badulla');
    await page.locator('#authLanguage').selectOption('en');
    await page.locator('#authEmail').fill('qa-resident@example.test');
    await page.locator('#authPassword').fill('QA-Strong-Password-2026');
    await page.locator('#authConfirmPassword').fill('QA-Strong-Password-2026');
  }

  // 0. Staff sign-in must clearly route residents to the separate community signup.
  const routeTest = await openApp();
  await routeTest.page.locator('[data-portal="officer"]').click();
  await routeTest.page.locator('#authFormCard').waitFor({state:'visible'});
  assert.equal(await routeTest.page.locator('#signupTab').isVisible(), false, 'Staff public signup remains disabled');
  assert.equal(await routeTest.page.locator('#authTabs').isVisible(), false, 'No confusing single-tab strip on staff login');
  await routeTest.page.locator('#residentSignupPrompt').waitFor({state:'visible'});
  await routeTest.page.locator('[data-action="residentSignup"]').click();
  assert.equal(await routeTest.page.locator('#portalLabel').innerText(), 'VILLAGE COMMUNITY');
  assert.equal(await routeTest.page.locator('#signupFields').isVisible(), true, 'Resident CTA opens signup directly');
  assert.equal(await routeTest.page.locator('#authSubmit').innerText(), 'Create account');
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
  await chooseCommunity(mobile.page);
  await mobile.page.locator('#signupTab').click();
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
  const tabletLayout = await tablet.page.evaluate(() => ({viewport:innerWidth,documentWidth:document.documentElement.scrollWidth,button:document.querySelector('#authSubmit').getBoundingClientRect().toJSON()}));
  assert.ok(tabletLayout.documentWidth <= tabletLayout.viewport, `Tablet has no horizontal overflow: ${JSON.stringify(tabletLayout)}`);
  assert.ok(tabletLayout.button.width > 0 && tabletLayout.button.height > 0, 'Tablet primary action is visible');
  assert.equal(tablet.pageErrors.length, 0, 'No uncaught browser errors on tablet');
  await tablet.context.close();

  console.log('AUTH QA PASS: portal selection, sign-up mode, mode reset, validation, signup session, sign-in session, confirmation-required handling, mobile layout, and no uncaught browser errors.');
} finally {
  if (browser) await browser.close();
  await new Promise(resolve => server.close(resolve));
}
