# Apple 로그인 켜기 (iOS 출시 준비)

2027-01-01부터 켜져 있습니다(`auth-client.js`의 `APPLE_LOGIN = true`). 콘솔 설정, 키, 환경변수, DB 변경, 백엔드 재배포를 마쳤습니다. 실제 Apple 계정 로그인과 탈퇴는 아직 확인하지 않았습니다. 끄려면 값을 `false`로 되돌립니다. Supabase client secret은 2027-06-30 전에 새로 만듭니다.

## 왜 필요한가
- 앱이 카카오·구글 로그인을 쓰므로 심사 규정 4.8에 따라 같은 수준의 다른 로그인이 필요합니다. 조건은 이름·이메일만 수집, 이메일 숨기기 가능, 동의 없는 광고 목적 수집 금지입니다. Apple 로그인이 이를 충족합니다.
- 이메일·비밀번호 가입은 이메일 숨기기를 제공하지 않아 대신할 수 있다고 보기 어렵습니다.

## 콘솔에서 준비할 값 (Apple Developer 가입 후)
| 위치 | 항목 | 값 |
|---|---|---|
| Apple · App ID | Bundle ID | `com.pinmapteam.pinmap`, Sign in with Apple과 App Groups 켜기 |
| Apple · App ID | 공유 확장 | `com.pinmapteam.pinmap.expo-sharing-extension`, App Groups 켜기 |
| Apple · App Group | 그룹 | `group.com.pinmapteam.pinmap` |
| Apple · Services ID | 웹 로그인용 ID | 예: `com.pinmapteam.pinmap.web` (팀이 확정) |
| Apple · Services ID | Domain | `<Supabase 프로젝트 ID>.supabase.co` |
| Apple · Services ID | Return URL | `https://<Supabase 프로젝트 ID>.supabase.co/auth/v1/callback` |
| Apple · Keys | Sign in with Apple 키 | Key ID와 `.p8` 파일. 한 번만 받을 수 있으니 비밀 보관소에 저장 |
| Apple · Membership | Team ID | 10자리 |
| Supabase · Auth · Apple | Client IDs | Services ID를 맨 앞에 입력 |
| Supabase · Auth · Apple | Secret | `.p8`, Key ID, Team ID, Services ID로 만든 client secret |
| Supabase · URL 설정 | Redirect URL | `https://pinmap-prototype.vercel.app/native-auth.html`, `https://pinmap-prototype.vercel.app/` (카카오·구글과 공용, 등록 여부만 확인) |

- **client secret은 최대 6개월마다 새로 만들어야 합니다.** 만료되면 Apple 로그인만 갑자기 실패하므로 달력에 갱신일을 넣어 주세요.
- 숨긴 이메일로 인증 메일을 보내려면 Apple의 이메일 릴레이 설정에 발신 도메인도 등록해야 합니다.
- Apple은 이름을 첫 로그인에만 줍니다. 핀맵은 닉네임을 앱에서 따로 받으므로 필수는 아닙니다.
- 한국에 기반을 둔 개발자는 새 Services ID를 등록할 때 서버 알림 주소를 내야 한다고 Apple이 안내합니다. Supabase는 이 알림을 지원하지 않으므로 백엔드의 `https://pinmap-backend.vercel.app/api/apple-notifications`를 등록합니다.

## 켜는 순서
1. 위 콘솔 설정을 마칩니다.
2. 백엔드 `APPLE.md`의 DB 변경과 환경변수를 적용하고 백엔드를 배포합니다.
3. `APPLE_LOGIN`을 `true`로 바꾸고 `python3 scripts/refresh-asset-versions.py`를 실행합니다. `tests/ios-release.test.cjs`의 꺼짐 검사도 함께 바꿉니다.
4. 웹과 iPhone에서 가입, 취소, 재로그인, 이메일 숨기기, 탈퇴를 확인합니다.

## 탈퇴 시 토큰 해지: 코드 완료, 실제 Apple 계정 확인 전
- 로그인 직후 `auth-client.js`가 Apple refresh token을 `POST /api/apple-token`으로 한 번 보냅니다. 서버가 암호화해 저장하고 탈퇴 때 Apple에 해지를 요청합니다.
- 서버가 해지를 확인하면(`appleRevoked: true`) 탈퇴 완료 화면에서 기기 설정 안내를 빼고, 확인하지 못하면 안내를 보여 줍니다.
- 필요한 환경변수, DB 변경, 서버 알림 주소는 백엔드 저장소의 `APPLE.md`에 있습니다.
- Supabase가 웹 로그인에서 refresh token(`provider_refresh_token`)을 실제로 주는지는 콘솔 설정 뒤에 확인해야 합니다.

## 버튼 규칙
- 로고는 Apple이 제공하는 이미지만 씁니다. 직접 그린 로고는 허용되지 않아 Apple 버튼 서버의 이미지를 불러옵니다.
- 다른 로그인 버튼보다 작으면 안 됩니다. 카카오·구글과 같은 64px 원형입니다. 밝은 화면은 검정, 어두운 화면은 흰색입니다.

## 근거
- https://developer.apple.com/app-store/review/guidelines/ (4.8, 5.1.1(v))
- https://developer.apple.com/documentation/technotes/tn3194-handling-account-deletions-and-revoking-tokens-for-sign-in-with-apple
- https://developer.apple.com/documentation/signinwithapplerestapi/revoke-tokens
- https://developer.apple.com/support/offering-account-deletion-in-your-app/
- https://developer.apple.com/design/human-interface-guidelines/sign-in-with-apple
- https://supabase.com/docs/guides/auth/social-login/auth-apple
