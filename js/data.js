/* NurseLab — 정적 사전·예시 데이터 */
(function () {
  'use strict';

  const DEFAULT_COURSES = [
    '간호연구방법론',
    '간호이론',
    '보건통계',
    '임상간호세미나',
    '논문지도'
  ];

  // 내분비 외래 추천 검색 칩 (한글 라벨 / PubMed·OpenAlex용 영문 쿼리 / 국내 DB용 한글 쿼리)
  const SEARCH_CHIPS = [
    { label: '당뇨병 자기관리 diabetes self-management', query: 'diabetes self-management', ko: '당뇨병 자기관리' },
    { label: '연속혈당측정 CGM continuous glucose monitoring', query: 'continuous glucose monitoring', ko: '연속혈당측정 CGM' },
    { label: '갑상선 기능저하/암 thyroid nursing care', query: 'thyroid cancer nursing care', ko: '갑상선 간호' },
    { label: '골다공증 osteoporosis education', query: 'osteoporosis education', ko: '골다공증 교육' },
    { label: '대사증후군 metabolic syndrome', query: 'metabolic syndrome', ko: '대사증후군' },
    { label: '인슐린 순응도 insulin adherence', query: 'insulin adherence', ko: '인슐린 순응도' },
    { label: '외래 간호교육 outpatient nurse education', query: 'outpatient nurse education', ko: '외래 간호교육' },
    { label: '저혈당 예방 hypoglycemia prevention', query: 'hypoglycemia prevention', ko: '저혈당 예방' }
  ];

  // 한글 검색어 → 영문 PubMed 쿼리 자동 변환용 사전
  const KO_TO_EN = {
    '당뇨병': 'diabetes', '당뇨': 'diabetes', '당화혈색소': 'HbA1c', '연속혈당측정': 'continuous glucose monitoring',
    'CGM': 'continuous glucose monitoring', '인슐린': 'insulin', '갑상선': 'thyroid', '골다공증': 'osteoporosis',
    '대사증후군': 'metabolic syndrome', '저혈당': 'hypoglycemia', '고혈당': 'hyperglycemia', '자기관리': 'self-management',
    '자기효능감': 'self-efficacy', '순응도': 'adherence', '외래': 'outpatient', '간호': 'nursing', '간호사': 'nurse',
    '간호교육': 'nurse education', '교육': 'education', '환자안전': 'patient safety', '감염관리': 'infection control',
    '노인': 'elderly', '돌봄': 'care', '교대근무': 'shift work', '수면': 'sleep', '소진': 'burnout', '스트레스': 'stress',
    '우울': 'depression', '합병증': 'complication', '발관리': 'foot care', '약물': 'medication', '교육효과': 'education effect',
    '중재': 'intervention', '연구': 'research', '환자': 'patient', '질환': 'disease', '건강': 'health', '삶의질': 'quality of life',
    '체중': 'weight', '비만': 'obesity', '운동': 'exercise', '식이': 'diet', '임상': 'clinical', '경험': 'experience',
    '예측': 'prediction', '위험요인': 'risk factors', '관리': 'management', '지식': 'knowledge', '실천': 'practice'
  };

  // 로컬 키워드 추출 사전: [표시어, 정규식(플래그 없이, 대소문자 무시)]
  const KEYWORD_DICT = [
    ['HbA1c', 'HbA1c|당화혈색소|헤모글로빈\\s*A1c'],
    ['CGM', 'CGM|연속\\s*혈당\\s*측정|continuous glucose monitoring'],
    ['인슐린', '인슐린|insulin'],
    ['당뇨', '당뇨(?:병)?|diabetes'],
    ['갑상선', '갑상선|thyroid'],
    ['골다공증', '골다공증|osteoporosis'],
    ['저혈당', '저혈당|hypoglycemia'],
    ['고혈당', '고혈당|hyperglycemia'],
    ['대사증후군', '대사\\s*증후군|metabolic syndrome'],
    ['자기효능감', '자기\\s*효능감|self-efficacy'],
    ['순응도', '순응도|복약\\s*순응|adherence|compliance'],
    ['외래', '외래|outpatient'],
    ['자가관리', '자가\\s*관리|자기\\s*관리|self-management|self-care'],
    ['BMI', 'BMI|체질량\\s*지수'],
    ['합병증', '합병증|complication'],
    ['발관리', '발\\s*관리|foot care'],
    ['PICO', 'PICO(?:T)?'],
    ['IRB', 'IRB|생명윤리|연구윤리'],
    ['근거기반', '근거\\s*기반|EBN|evidence-based'],
    ['체계적 문헌고찰', '체계적\\s*문헌\\s*고찰|메타\\s*분석|systematic review|meta-analysis'],
    ['문헌고찰', '문헌\\s*고찰|literature review'],
    ['양적연구', '양적\\s*연구|quantitative'],
    ['질적연구', '질적\\s*연구|qualitative'],
    ['현상학', '현상학|phenomenolog'],
    ['근거이론', '근거\\s*이론|grounded theory'],
    ['포커스그룹', '포커스\\s*그룹|focus group'],
    ['인터뷰', '인터뷰|면담|interview'],
    ['설문', '설문|questionnaire|survey'],
    ['실험군', '실험군|중재군|intervention group'],
    ['대조군', '대조군|control group'],
    ['사전조사', '사전\\s*조사|사전\\s*검사|pretest|pre-test'],
    ['사후조사', '사후\\s*조사|사후\\s*검사|posttest|post-test'],
    ['무작위', '무작위|random(?:ized|ised|ization)?|RCT'],
    ['표본수', '표본\\s*수|대상자\\s*수|sample size|G\\*Power|검정력'],
    ['편의표집', '편의\\s*표집|눈덩이|convenience sampling'],
    ['신뢰도', '신뢰도|Cronbach|reliability'],
    ['타당도', '타당도|validity'],
    ['유의수준', '유의\\s*수준|유의\\s*확률|significance'],
    ['t-test', 't-?test|t\\s*검정'],
    ['ANOVA', 'ANOVA|분산\\s*분석'],
    ['회귀분석', '회귀\\s*분석|regression'],
    ['상관관계', '상관\\s*관계|상관\\s*분석|correlation'],
    ['카이제곱', '카이\\s*제곱|chi-?square|χ2|χ²'],
    ['효과크기', '효과\\s*크기|effect size|Cohen'],
    ['SPSS', 'SPSS|R\\s*프로그램|Python'],
    ['연구문제', '연구\\s*문제|연구\\s*질문|research question'],
    ['가설', '가설|hypothes'],
    ['매개효과', '매개\\s*효과|mediation'],
    ['조절효과', '조절\\s*효과|moderation'],
    ['동의서', '동의서|consent'],
    ['교육', '교육|education'],
    ['중재', '중재|intervention']
  ];

  // 숫자·통계 수치 추출 (p<, n=, α=, CI, %, M=, SD=, β=, r/t/F, HbA1c 포함)
  const STAT_PATTERN = '(?:p\\s*[<>=≤≥]\\s*\\.?\\d+(?:\\.\\d+)?|\\bn\\s*=\\s*\\d[\\d,]*|α\\s*=\\s*\\.?\\d+(?:\\.\\d+)?|(?:95\\s*%\\s*)?CI\\s*[=:]?\\s*\\[?\\d+(?:\\.\\d+)?\\s*[-~–]\\s*\\d+(?:\\.\\d+)?|\\d+(?:\\.\\d+)?\\s*%|M\\s*=\\s*\\d+(?:\\.\\d+)?|SD\\s*=\\s*\\d+(?:\\.\\d+)?|β\\s*=\\s*-?\\.?\\d+(?:\\.\\d+)?|(?:r|t|F|χ²)\\s*=\\s*-?\\.?\\d+(?:\\.\\d+)?|HbA1c\\s*(?:은|는|이|가|의)?\\s*[:=]?\\s*\\(?\\s*\\d+(?:\\.\\d+)?\\s*%|HbA1c)';

  // 과제·일정 문장 추출 (강한 표현 — 확인·참고·PICO는 문맥 규칙과 함께 별도 처리)
  const ACTION_WORDS = ['제출', '과제', '마감', '까지', '읽어', '준비', '발표', '시험', '퀴즈', 'IRB',
    '연구계획서', '동의서', '레포트', '보고서', '다음 주', '다음주', '예습', '복습', '조별', '기한', '첨삭', '피드백', '리뷰'];

  // 외래 중심 근무 스케줄 칩
  const SCHEDULE_TYPES = [
    { key: 'clinic', label: '외래', short: '외래', color: '#0F766E' },
    { key: 'grad', label: '대학원', short: '대학원', color: '#7C3AED' },
    { key: 'off', label: '연차', short: '연차', color: '#D97706' },
    { key: 'conference', label: '학회', short: '학회', color: '#2563EB' },
    { key: 'research', label: '연구', short: '연구', color: '#059669' }
  ];

  const RESEARCH_TYPES = ['양적연구', '질적연구', '혼합연구', '체계적 문헌고찰/메타분석'];

  const CHAPTERS = [
    { key: 'intro', label: 'Ⅰ. 서론' },
    { key: 'lit', label: 'Ⅱ. 문헌고찰' },
    { key: 'method', label: 'Ⅲ. 연구방법' },
    { key: 'result', label: 'Ⅳ. 연구결과' },
    { key: 'discussion', label: 'Ⅴ. 논의 및 결론' }
  ];

  const CHECKLIST_IRB = [
    ['irb1', 'IRB 심의 신청서 작성 완료'],
    ['irb2', '연구계획서(프로토콜) 첨부'],
    ['irb3', '동의서(설명문·동의서) 초안 작성'],
    ['irb4', '대상자 선정·제외 기준 명시'],
    ['irb5', '개인정보 수집·보관·폐기 계획 기재'],
    ['irb6', '설문지·측정도구 첨부'],
    ['irb7', '연구자 교육 이수증 준비'],
    ['irb8', '기관(병원) 협조·승인 절차 확인']
  ];

  const CHECKLIST_THESIS = [
    ['th1', '연구문제가 PICO로 명확히 정리됨'],
    ['th2', '문헌고찰이 최근 5년 자료 중심으로 정리됨'],
    ['th3', '연구설계가 연구문제에 적합함'],
    ['th4', '표본수 근거(G*Power 등) 제시'],
    ['th5', '측정도구의 신뢰도·타당도 확인'],
    ['th6', '자료수집 절차와 윤리적 고려 서술'],
    ['th7', '통계분석 방법이 명확히 기술됨'],
    ['th8', '연구결과 표·그림이 일관됨'],
    ['th9', '논의에서 선행연구와 비교함'],
    ['th10', '국문·영문 초록과 참고문헌(APA 7판) 점검']
  ];

  const AI_PROMPT_KINDS = [
    { key: 'title', label: '연구 질문·제목 다듬기', icon: '1' },
    { key: 'matrix', label: '문헌고찰 비교표(Matrix)', icon: '2' },
    { key: 'design', label: '연구 설계·표본수·통계 추천', icon: '3' },
    { key: 'notes', label: '수업 녹음 → 학술 핵심 정리', icon: '4' },
    { key: 'abstract', label: '국·영문 초록 교정', icon: '5' }
  ];

  window.NLData = {
    DEFAULT_COURSES, SEARCH_CHIPS, KO_TO_EN, KEYWORD_DICT, STAT_PATTERN, ACTION_WORDS,
    SCHEDULE_TYPES, RESEARCH_TYPES, CHAPTERS, CHECKLIST_IRB, CHECKLIST_THESIS, AI_PROMPT_KINDS
  };
})();
