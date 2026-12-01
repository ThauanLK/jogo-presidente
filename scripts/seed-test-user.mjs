const credentials = {
  email: 'teste@presidencia.test',
  password: 'PresidenciaTeste2027!',
};

async function main() {
  for (const file of ['../apps/web/.env.local', '../.env']) {
    try {
      process.loadEnvFile(new URL(file, import.meta.url));
    } catch (error) {
      if (error.code !== 'ENOENT') throw error;
    }
  }

  const port = process.env.WEB_PORT || '3000';
  const url = new URL(process.env.APP_ORIGIN || `http://localhost:${port}`);
  const loopbackHosts = ['localhost', '127.0.0.1', '[::1]'];
  if (!loopbackHosts.includes(url.hostname) || !['http:', 'https:'].includes(url.protocol)) {
    throw new Error('Use uma origem local no APP_ORIGIN para criar a conta de teste.');
  }

  const origin = url.origin;
  const options = {
    method: 'POST',
    headers: { Origin: origin, 'Content-Type': 'application/json' },
    body: JSON.stringify(credentials),
    redirect: 'error',
  };

  async function request(action) {
    try {
      return await fetch(`${origin}/api/auth/${action}`, { ...options, signal: AbortSignal.timeout(5_000) });
    } catch (error) {
      const code = error.cause?.code ?? error.name;
      throw new Error(`Falha ao acessar ${origin} (${code}). Verifique se o app local está rodando.`);
    }
  }

  const registration = await request('register');
  if (registration.status !== 201 && registration.status !== 409) {
    throw new Error(`O cadastro retornou HTTP ${registration.status}.`);
  }

  const login = await request('login');
  if (login.status === 401 && registration.status === 409) {
    throw new Error('A conta de teste já existe com outra senha. A senha atual foi preservada.');
  }
  if (login.status !== 200) throw new Error(`O login retornou HTTP ${login.status}.`);

  console.log(registration.status === 201 ? 'Conta de teste criada.' : 'Conta de teste já cadastrada.');
  console.log(`E-mail — ${credentials.email}\nSenha — ${credentials.password}`);
}

try {
  await main();
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
