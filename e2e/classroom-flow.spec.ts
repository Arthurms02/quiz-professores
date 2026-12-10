import { expect, test, type BrowserContext, type Page } from "@playwright/test";

const baseURL = process.env.PLAYWRIGHT_BASE_URL ?? "http://localhost:3000";
const teacherUsername = process.env.ADMIN_USERNAME ?? "admin";
const teacherPassword = process.env.ADMIN_PASSWORD ?? "1234";

type QuestionData = {
  prompt: string;
  options: string[];
  correct: string;
  wrong: string;
};

async function addQuestion(page: Page, question: QuestionData): Promise<void> {
  await page.locator("#enunciado").fill(question.prompt);
  for (const [index, option] of question.options.entries()) {
    const letter = String.fromCharCode(65 + index);
    await page.getByLabel(`Texto da alternativa ${letter}`).fill(option);
  }
  const correctIndex = question.options.indexOf(question.correct);
  if (correctIndex < 0) throw new Error(`Alternativa correta não encontrada em ${question.prompt}`);
  const correctLetter = String.fromCharCode(65 + correctIndex);
  await page.getByLabel(`Marcar alternativa ${correctLetter} como correta`).check();
  await page.getByLabel("Tempo personalizado em segundos").fill("30");
  await page.getByRole("button", { name: "Adicionar questão" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Questão adicionada" })).toBeVisible();
}

async function joinAsStudent(page: Page, roomCode: string, nickname: string): Promise<void> {
  await page.goto(baseURL);
  await page.getByLabel("Código da sala").fill(roomCode);
  await page.getByLabel("Seu apelido").fill(nickname);
  await page.getByRole("button", { name: "Entrar na sala" }).click();
  await expect(page.getByRole("heading", { name: new RegExp(`Mandou bem, ${nickname}`) })).toBeVisible();
}

async function chooseAnswer(page: Page, answerText: string): Promise<void> {
  const answerButton = page.getByRole("button").filter({ hasText: answerText });
  await expect(answerButton).toBeVisible();
  await expect(answerButton).toBeEnabled();
  await answerButton.click();
}

async function expectFeedback(page: Page, correct: boolean): Promise<void> {
  if (correct) {
    await expect(page.getByRole("status").filter({ hasText: /Acertou!/ })).toBeVisible();
  } else {
    await expect(page.getByRole("status").filter({ hasText: "Quase lá! Agora é esperar o fim da rodada." })).toBeVisible();
  }
}

async function closeContext(context: BrowserContext): Promise<void> {
  await context.close();
}

test("professor e dois alunos concluem uma partida em contextos isolados", async ({ browser }) => {
  test.setTimeout(120_000);
  const teacherContext = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
  const student1Context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
  });
  const student2Context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
  });

  try {
    const teacher = await teacherContext.newPage();
    const student1 = await student1Context.newPage();
    const student2 = await student2Context.newPage();

    await teacher.goto(`${baseURL}/professor/login`);
    await teacher.getByLabel("Usuário").fill(teacherUsername);
    // The adjacent "Mostrar senha" toggle also carries a password-related
    // accessible label, so target the login input by its stable id.
    await teacher.locator("#password").fill(teacherPassword);
    await teacher.getByRole("button", { name: "Entrar no painel" }).click();
    await expect(teacher).toHaveURL(/\/professor\/dashboard$/);

    await teacher.getByRole("button", { name: "Criar nova sala" }).click();
    const codeCard = teacher.locator("section").filter({ hasText: "Código da sua sala" });
    const roomCode = (await codeCard.locator("strong").innerText()).trim();
    expect(roomCode).toMatch(/^[A-Z0-9]{6}$/);

    const questions: QuestionData[] = [
      {
        prompt: "Geografia: qual é a capital do Brasil?",
        options: ["Brasília", "Rio de Janeiro", "Salvador", "Recife"],
        correct: "Brasília",
        wrong: "Rio de Janeiro",
      },
      {
        prompt: "Oceanos: qual é o maior oceano da Terra?",
        options: ["Oceano Atlântico", "Oceano Pacífico", "Oceano Índico", "Oceano Ártico"],
        correct: "Oceano Pacífico",
        wrong: "Oceano Atlântico",
      },
    ];
    for (const question of questions) await addQuestion(teacher, question);

    await teacher.getByRole("link", { name: "Abrir sala ao vivo" }).click();
    await expect(teacher).toHaveURL(new RegExp(`/professor/sala/${roomCode}$`));

    await Promise.all([
      joinAsStudent(student1, roomCode, "Aluno_1"),
      joinAsStudent(student2, roomCode, "Aluno_2"),
    ]);
    await expect(teacher.getByText("Aluno_1", { exact: true })).toBeVisible();
    await expect(teacher.getByText("Aluno_2", { exact: true })).toBeVisible();

    await teacher.getByRole("button", { name: "Iniciar jogo" }).click();
    await expect(student1.getByText("Questão 1 de 2", { exact: true })).toBeVisible();
    await expect(student2.getByText("Questão 1 de 2", { exact: true })).toBeVisible();
    await expect(student1.locator('[aria-label^="Tempo restante:"]')).toBeVisible();
    await expect(student2.locator('[aria-label^="Tempo restante:"]')).toBeVisible();

    await Promise.all([
      chooseAnswer(student1, questions[0].correct),
      chooseAnswer(student2, questions[0].wrong),
    ]);
    await Promise.all([expectFeedback(student1, true), expectFeedback(student2, false)]);

    await teacher.getByRole("button", { name: "Encerrar e avançar" }).click();
    const liveRanking = teacher.locator("section").filter({ hasText: "Ranking ao vivo" });
    const firstPlayerRow = liveRanking.getByRole("listitem").filter({ hasText: "Aluno_1" });
    const secondPlayerRow = liveRanking.getByRole("listitem").filter({ hasText: "Aluno_2" });
    await expect(firstPlayerRow).toBeVisible();
    await expect(secondPlayerRow).toBeVisible();
    const firstScore = Number((await firstPlayerRow.innerText()).match(/([\d.]+)\s*pts/)?.[1]?.replaceAll(".", ""));
    const secondScore = Number((await secondPlayerRow.innerText()).match(/([\d.]+)\s*pts/)?.[1]?.replaceAll(".", ""));
    expect(firstScore, "Aluno_1 deve ter pontuação após acertar").toBeGreaterThan(0);
    expect(firstScore, "Aluno_1 deve superar Aluno_2 após a primeira questão").toBeGreaterThan(secondScore);

    await expect(student1.getByText("Questão 2 de 2", { exact: true })).toBeVisible();
    await expect(student2.getByText("Questão 2 de 2", { exact: true })).toBeVisible();
    await Promise.all([
      chooseAnswer(student1, questions[1].correct),
      chooseAnswer(student2, questions[1].wrong),
    ]);
    await Promise.all([expectFeedback(student1, true), expectFeedback(student2, false)]);

    await teacher.getByRole("button", { name: "Ver resultado final" }).click();
    await Promise.all([
      expect(student1.getByText("Fim de jogo")).toBeVisible(),
      expect(student2.getByText("Fim de jogo")).toBeVisible(),
      expect(teacher.getByText("Fim de jogo")).toBeVisible(),
    ]);

    for (const page of [teacher, student1, student2]) {
      const firstPlace = page.getByText("1º", { exact: true }).locator("xpath=../..");
      await expect(firstPlace.getByText("Aluno_1", { exact: true })).toBeVisible();
    }
  } finally {
    await Promise.all([
      closeContext(teacherContext),
      closeContext(student1Context),
      closeContext(student2Context),
    ]);
  }
});
