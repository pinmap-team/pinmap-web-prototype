const {test}=require('node:test'),assert=require('node:assert/strict');
const returnUrl=require('../native-auth-return.js');
test('native auth relay forwards only PKCE code to the fixed app URI',()=>{
 assert.equal(returnUrl('?code=a%2Bb&redirect_to=https://evil.test&callback=javascript:alert(1)'), 'pinmap://auth/callback?code=a%2Bb');
 assert.equal(returnUrl(''),null);assert.equal(returnUrl('?code='+'a'.repeat(4096)),null);
});
test('native auth relay rejects session tokens and returns provider errors without arbitrary parameters',()=>{
 for(const key of ['access_token','refresh_token','provider_token']){
  assert.equal(returnUrl('?code=abc&'+key+'=secret'),null);assert.equal(returnUrl('?code=abc','#'+key+'=secret'),null);
 }
 assert.equal(returnUrl('','#error=access_denied&error_description=Cancelled&next=https://evil.test'), 'pinmap://auth/callback?error=access_denied&error_description=Cancelled');
});
