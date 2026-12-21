# 널스랩 NurseLab — 간호대학원 연구 워크스페이스

내분비 외래 간호사이자 간호대학원생을 위한 올인원 연구·수업·논문 웹앱입니다.

- 라이브: https://kiyoung762-design.github.io/nurse-lab/
- 모든 녹음·노트·논문·연구 초안은 사용자 브라우저(IndexedDB / localStorage)에만 저장됩니다.

## 기능

1. **홈** — 다음 수요일 대학원 수업 D-Day, 이번 학기 주차, 외래 중심 근무표(외래/대학원/연차/학회/연구), 내 현황 요약
2. **녹음·노트** — 실제 마이크 녹음(MediaRecorder), 실시간 한국어 받아쓰기(Web Speech API), 타임스탬프 북마크 4종, 과목·주차별 문서 축적, 로컬 요약·키워드 추출, .md/.doc/PDF/오디오 내보내기
3. **논문검색** — PubMed E-utilities · OpenAlex · CrossRef 실시간 검색, 연도·정렬 필터, 내분비 추천 키워드, RISS·KCI·DBpia·KISS·ScienceON 바로가기, **초록 핵심 정리(목적·방법·결과·결론 + 핵심 수치 칩)**, APA 7판 복사, 서재 저장
4. **내 연구** — 연구 프로젝트, PICO 설계, **쉽게 쓰기 마법사(5단계 → 초안 자동 조립)**, 5장 직접 편집 에디터(수업 문서·논문 인용 삽입), IRB·석사논문 체크리스트, 논문 다듬기 프롬프트 생성기
5. **서재·백업** — 읽기 상태·별점·메모·PICO, APA 참고문헌 일괄 복사, 문헌고찰 비교표, JSON 백업/복원, 전체 초안 내보내기

## 기술

순수 정적 HTML/CSS/JS (빌드 없음) · PWA(manifest + service worker) · IndexedDB · GitHub Pages
