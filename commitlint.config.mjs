// 커밋 규칙의 정본은 docs/conventions.md다. 여기는 그것을 기계가 검사하는 형태로 옮긴 것이다.
// 규칙을 바꿀 때는 두 곳을 함께 고친다.

const HEADER_MAX = 72;
const LINE_MAX = 100; // 본문·푸터 한 줄 (config-conventional 기본값)

// Dependabot이 만드는 커밋은 기계 생성이라 사람용 길이 규칙에서 제외한다.
// 패키지 이름이 길면 72자를 넘는데, 그것 때문에 보안 패치가 막히면 본말전도다.
// 본문에도 릴리스 노트 URL이 들어가 100자를 넘는다.
// commitlint의 `ignores`는 모든 규칙을 건너뛰므로 쓰지 않는다. 길이 규칙만 예외로 둔다.
const DEPENDABOT = /^(fix|chore)\(deps(-dev)?\): bump /;

export default {
  extends: ['@commitlint/config-conventional'],
  plugins: [
    {
      rules: {
        'stin/header-max-length': ({ header }) => {
          if (!header || DEPENDABOT.test(header) || header.length <= HEADER_MAX) return [true];
          return [
            false,
            `제목이 ${header.length}자입니다 (상한 ${HEADER_MAX}). 무엇을 했는지만 제목에 남기고 이유는 본문으로 옮기세요.`,
          ];
        },
        'stin/body-max-line-length': ({ header, body, footer }) => {
          if (header && DEPENDABOT.test(header)) return [true];
          const long = [body, footer]
            .filter(Boolean)
            .flatMap((t) => t.split('\n'))
            .find((line) => line.length > LINE_MAX);
          if (!long) return [true];
          return [false, `본문 한 줄이 ${LINE_MAX}자를 넘습니다. 줄을 나누세요: ${long.slice(0, 40)}…`];
        },
        'stin/subject-noun-ending': ({ subject }) => {
          // 끝에 붙은 (#12) 같은 괄호는 떼고 본다.
          if (!subject || !/다\s*(\([^)]*\))?$/.test(subject.trim())) return [true];
          return [
            false,
            '설명을 `~한다`·`~했다`로 끝내지 않습니다. `…추가`, `…수정`처럼 명사형으로 끝내세요 (docs/conventions.md).',
          ];
        },
      },
    },
  ],
  rules: {
    'type-enum': [
      2,
      'always',
      ['feat', 'fix', 'docs', 'refactor', 'test', 'chore', 'ci', 'build', 'perf'],
    ],
    // deps/deps-dev는 Dependabot이 만드는 스코프다 (.github/dependabot.yml).
    'scope-enum': [2, 'always', ['web', 'api', 'types', 'docs', 'infra', 'deps', 'deps-dev']],
    'header-max-length': [0],
    'stin/header-max-length': [2, 'always'],
    'body-max-line-length': [0],
    'footer-max-line-length': [0],
    'stin/body-max-line-length': [2, 'always'],
    'stin/subject-noun-ending': [2, 'always'],
    // 설명은 한국어로 쓴다. 영어 대소문자 규칙을 적용하지 않는다.
    'subject-case': [0],
  },
};
