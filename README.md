# 토핑작 도우미 (쿠키런: 킹덤 비공식 팬메이드)

보유한 토핑·타르트·비스킷을 입력해 두면, 원하는 **전체 장착 효과**에 정확히 맞는 토핑 5개 + 타르트 1개 + 비스킷 1개 조합을 찾아 주는 정적 웹사이트입니다. 서버 없이 브라우저만으로 동작하며 데이터는 기기 브라우저(localStorage)에 저장됩니다.

## 파일 구성

```
index.html        화면 뼈대
css/style.css     디자인 (갤럭시탭 S10 FE 2304×1440 기준, 세로 화면 대응)
js/data.js        게임 규칙·수치 (토핑 수치, 세트 효과, 특별토핑 쿠키 목록 등) ← 규칙 수정은 여기서
js/images.js      토핑·타르트·비스킷 형태 이미지(자동 생성, base64) — 직접 수정하지 않음
js/icons.js       아이콘 (토핑·타르트·비스킷 모두 images.js 이미지 사용)
js/solver.js      추천 계산 엔진
js/worker.js      계산용 Web Worker 진입점 (설정에서 추가한 특별토핑 시리즈를 등록한 뒤 solver.js 실행)
js/app.js         화면 동작·저장·백업
```

## GitHub Pages로 처음 올리기 (새 계정)

1. 새 GitHub 계정으로 로그인 → 오른쪽 위 **+ → New repository**
2. Repository name 예: `crk-topping` · **Public** 선택 → **Create repository**
3. 저장소 화면에서 **uploading an existing file** (또는 **Add file → Upload files**) 클릭
4. 이 폴더의 파일·폴더(`index.html`, `css`, `js`, `README.md`)를 **폴더 구조 그대로** 끌어다 놓기 → **Commit changes**
5. **Settings → Pages** → Source: **Deploy from a branch**, Branch: **main** / **/(root)** → **Save**
6. 1~2분 뒤 `https://<계정이름>.github.io/crk-topping/` 주소로 접속

## 수정 사항 반영하기

1. Claude 프로젝트에서 수정된 파일을 받는다 (zip 또는 개별 파일)
2. GitHub 저장소에서 **Add file → Upload files** 로 같은 경로에 덮어쓰기 → **Commit changes**
3. 1~2분 뒤 사이트를 **새로고침** (안 바뀌면 길게 눌러 새로고침 / 캐시 삭제)

> 파일마다 `?v=버전` 이 붙어 있어 버전이 바뀌면 브라우저가 새 파일을 받습니다.

## 데이터 백업

입력한 장비는 접속한 기기·브라우저에만 저장됩니다. **설정·백업 → 백업 파일 내려받기**로 JSON 파일을 보관하고, 다른 기기에서는 **백업 파일 불러오기**로 옮기세요. (직접 추가한 쿠키, 쿠키별 전투 유형, 새로 추가한 특별토핑 시리즈도 백업에 함께 들어갑니다.)

---
쿠키런: 킹덤 및 관련 명칭·이미지의 권리는 데브시스터즈에 있습니다. 토핑·타르트·비스킷 이미지는 사용자가 직접 제공한 파일이며, 이 사이트는 비공식 팬메이드 도구입니다. 공개 저장소에 올릴 때는 이미지 사용에 따른 권리 문제를 유의하세요.
