// Idiomas de la interfaz. Español es la base: inglés y portugués tienen que tener las mismas claves
// (si falta una, TypeScript no compila). Sin dependencias: un diccionario por idioma y {param} para interpolar.

import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';

export type Idioma = 'es' | 'en' | 'pt';
export const IDIOMAS: { codigo: Idioma; nombre: string }[] = [
  { codigo: 'es', nombre: 'Español' },
  { codigo: 'en', nombre: 'English' },
  { codigo: 'pt', nombre: 'Português' },
];

const es = {
  idioma: 'Idioma',
  cargando: 'Cargando…',
  salir: 'Salir',
  lema: 'El .env de tu equipo, cifrado de punta a punta.',
  probarDemo: 'Probar la demo',
  notaDemo: 'Entra con una cuenta compartida de ejemplo, editora del equipo «Acme API (demo)». Cualquiera puede verla y editarla: no guardes nada real.',
  pisarClave: '¿Reemplazar la clave de Cofre que ya tiene este navegador por la de la demo? La otra cuenta perdería acceso a sus equipos en este navegador.',
  o: 'o',
  heroBajada: 'Compartí las variables de entorno con tu equipo sin que el servidor pueda leerlas. Ni Supabase, ni nadie más.',
  heroPunto1: 'Claves post-cuánticas (ML-KEM-768 + X25519) generadas en tu navegador. La privada nunca sale de tu dispositivo.',
  heroPunto2: 'Invitaciones de un solo uso: el dueño confirma a cada persona comparando una huella de 4 emojis.',
  heroPunto3: 'Roles dueño, editor y lector, y cambios en vivo: «ana@equipo.dev cambió STRIPE_KEY».',
  heroVosVes: 'Lo que ves vos',
  heroServidorVe: 'Lo que guarda Supabase',
  entrar: 'Entrar',
  crearCuenta: 'Crear cuenta',
  email: 'Email',
  contrasena: 'Contraseña',
  notaRegistro: 'Se generan tus claves en este navegador. La privada nunca sale de este dispositivo.',
  avisoOtraClave:
    'Este navegador ya tiene la clave de otra cuenta de Cofre. Si creás una cuenta nueva acá, esa otra cuenta pierde acceso a sus equipos en este navegador.',
  infoSinClave:
    'Este navegador todavía no tiene una clave de Cofre. Si ya tenés cuenta, entrá desde el dispositivo donde la creaste; si no, elegí «{crear}».',
  contrasenaCorta: 'La contraseña debe tener al menos 8 caracteres',
  algoSalioMal: 'Algo salió mal',
  unMomento: 'Un momento…',

  misEquipos: 'Mis equipos',
  sinEquipos: 'Todavía no estás en ningún equipo. Creá el primero abajo.',
  esperandoConfirmacion: '(esperando confirmación)',
  nombreEquipoNuevo: 'nombre del equipo nuevo',
  creando: 'Creando…',
  crearEquipo: 'Crear equipo',

  abriendoEquipo: 'Abriendo equipo…',
  noSePudoAbrirEquipo: 'No se pudo abrir el equipo',
  volverEquipos: 'Volver a mis equipos',
  esperandoDueno: 'Esperando que el dueño te confirme.',
  tuHuella: 'Tu huella, para que el dueño la compare con vos por otro canal:',
  variables: 'Variables',
  miembros: 'Miembros',
  cerrarAviso: 'Cerrar aviso',
  huellaAria: 'huella de la clave',

  mensajeInvitacion: 'Te invitaron a un equipo en Cofre. Entrá o creá tu cuenta para aceptar.',
  aceptandoInvitacion: 'Aceptando invitación…',
  entrasteComo: 'Listo. Entraste como',
  pendienteDeConfirmacion: ', pendiente de confirmación.',
  duenoDebeConfirmar: 'El dueño del equipo tiene que confirmar tu huella para darte acceso a las variables.',
  irAlEquipo: 'Ir al equipo',
  irAMisEquipos: 'Ir a mis equipos',

  nMiembros: '{n} miembro(s)',
  invitar: 'Invitar',
  rolInvitado: 'Rol de la persona invitada',
  generarLink: 'Generar link',
  cerrar: 'Cerrar',
  copiar: 'Copiar',
  copiado: 'Copiado',
  notaLink: 'De un solo uso y vence en 24 horas. Cuando la persona entre, vas a ver su huella para confirmarla.',
  noSePudoCopiarLink: 'No se pudo copiar; seleccioná el link a mano',
  noSePudoCompletar: 'No se pudo completar la acción',
  claveNoAbierta: 'Todavía no se abrió la clave del equipo',
  colEmail: 'Email',
  colRol: 'Rol',
  colEstado: 'Estado',
  colAcciones: 'Acciones',
  vos: '(vos)',
  confirmarTitulo: 'Confirmá que la huella coincide con la que te muestra esa persona',
  confirmar: 'Confirmar',
  sacarPregunta: '¿Sacar a {email} del equipo?',
  sacar: 'Sacar',
  notaHuella: 'Antes de confirmar, compará la huella de 4 emojis con la que ve la otra persona en su pantalla, por otro canal.',

  copiarEnv: 'Copiar como .env',
  descargarEnv: 'Descargar .env',
  verServidor: 'Ver como lo ve el servidor',
  nuevaVariable: 'Nueva variable',
  rolLector: 'Tu rol es lector',
  copiadoPortapapeles: 'Copiado al portapapeles',
  noSePudoCopiar: 'No se pudo copiar',
  nombreInvalido: 'El nombre solo puede tener letras, números y _ (y no empezar con número)',
  nombreRepetido: 'Ya existe una variable con ese nombre',
  borrarPregunta: '¿Borrar {nombre}? No se puede deshacer.',
  phNombre: 'NOMBRE',
  phValor: 'valor',
  guardar: 'Guardar',
  cancelar: 'Cancelar',
  notaServidor:
    'Esto es todo lo que guarda Supabase: un nonce y texto ilegible. Ni los nombres ni los valores salen de tu navegador.',
  sinVariables: 'Este equipo todavía no tiene variables.',
  colNombre: 'Nombre',
  colValor: 'Valor',
  mostrar: 'Mostrar',
  ocultar: 'Ocultar',
  editar: 'Editar',
  borrar: 'Borrar',

  noDescifrable: '(no se pudo descifrar)',
  alguien: 'Alguien',
  avisoCambio: '{quien} cambió {nombre}',
  avisoBorrado: '{quien} borró {nombre}',
  noSosMiembro: 'No sos miembro de este equipo',
  yaNoSosMiembro: 'Ya no sos miembro de este equipo',

  rol_dueno: 'dueño',
  rol_editor: 'editor',
  rol_lector: 'lector',
  estado_pendiente: 'pendiente',
  estado_activo: 'activo',
};

export type Clave = keyof typeof es;

const en: Record<Clave, string> = {
  idioma: 'Language',
  cargando: 'Loading…',
  salir: 'Sign out',
  lema: "Your team's .env, end-to-end encrypted.",
  probarDemo: 'Try the demo',
  notaDemo: 'Signs you in to a shared sample account, editor of the «Acme API (demo)» team. Anyone can see and edit it: don\'t store anything real.',
  pisarClave: "Replace the Cofre key this browser already has with the demo one? The other account would lose access to its teams in this browser.",
  o: 'or',
  heroBajada: "Share environment variables with your team without the server being able to read them. Not Supabase, not anyone else.",
  heroPunto1: 'Post-quantum keys (ML-KEM-768 + X25519) generated in your browser. The private key never leaves your device.',
  heroPunto2: 'Single-use invites: the owner confirms each person by comparing a 4-emoji fingerprint.',
  heroPunto3: 'Owner, editor and viewer roles, plus live updates: «ana@team.dev changed STRIPE_KEY».',
  heroVosVes: 'What you see',
  heroServidorVe: 'What Supabase stores',
  entrar: 'Sign in',
  crearCuenta: 'Create account',
  email: 'Email',
  contrasena: 'Password',
  notaRegistro: 'Your keys are generated in this browser. The private key never leaves this device.',
  avisoOtraClave:
    'This browser already holds the key of another Cofre account. If you create a new account here, that other account loses access to its teams in this browser.',
  infoSinClave:
    "This browser doesn't have a Cofre key yet. If you already have an account, sign in from the device where you created it; otherwise, choose «{crear}».",
  contrasenaCorta: 'The password must be at least 8 characters long',
  algoSalioMal: 'Something went wrong',
  unMomento: 'One moment…',

  misEquipos: 'My teams',
  sinEquipos: "You're not in any team yet. Create the first one below.",
  esperandoConfirmacion: '(awaiting confirmation)',
  nombreEquipoNuevo: 'new team name',
  creando: 'Creating…',
  crearEquipo: 'Create team',

  abriendoEquipo: 'Opening team…',
  noSePudoAbrirEquipo: "Couldn't open the team",
  volverEquipos: 'Back to my teams',
  esperandoDueno: 'Waiting for the owner to confirm you.',
  tuHuella: 'Your fingerprint, so the owner can compare it with you over another channel:',
  variables: 'Variables',
  miembros: 'Members',
  cerrarAviso: 'Close notice',
  huellaAria: 'key fingerprint',

  mensajeInvitacion: "You've been invited to a team on Cofre. Sign in or create your account to accept.",
  aceptandoInvitacion: 'Accepting invitation…',
  entrasteComo: 'Done. You joined as',
  pendienteDeConfirmacion: ', pending confirmation.',
  duenoDebeConfirmar: 'The team owner has to confirm your fingerprint to give you access to the variables.',
  irAlEquipo: 'Go to team',
  irAMisEquipos: 'Go to my teams',

  nMiembros: '{n} member(s)',
  invitar: 'Invite',
  rolInvitado: 'Role for the invited person',
  generarLink: 'Generate link',
  cerrar: 'Close',
  copiar: 'Copy',
  copiado: 'Copied',
  notaLink: "Single use, expires in 24 hours. When the person joins, you'll see their fingerprint to confirm them.",
  noSePudoCopiarLink: "Couldn't copy; select the link manually",
  noSePudoCompletar: "Couldn't complete the action",
  claveNoAbierta: "The team key hasn't been opened yet",
  colEmail: 'Email',
  colRol: 'Role',
  colEstado: 'Status',
  colAcciones: 'Actions',
  vos: '(you)',
  confirmarTitulo: 'Confirm that the fingerprint matches the one that person sees',
  confirmar: 'Confirm',
  sacarPregunta: 'Remove {email} from the team?',
  sacar: 'Remove',
  notaHuella: 'Before confirming, compare the 4-emoji fingerprint with the one the other person sees on their screen, over another channel.',

  copiarEnv: 'Copy as .env',
  descargarEnv: 'Download .env',
  verServidor: 'View as the server sees it',
  nuevaVariable: 'New variable',
  rolLector: 'Your role is viewer',
  copiadoPortapapeles: 'Copied to clipboard',
  noSePudoCopiar: "Couldn't copy",
  nombreInvalido: 'The name can only contain letters, numbers and _ (and cannot start with a number)',
  nombreRepetido: 'A variable with that name already exists',
  borrarPregunta: 'Delete {nombre}? This cannot be undone.',
  phNombre: 'NAME',
  phValor: 'value',
  guardar: 'Save',
  cancelar: 'Cancel',
  notaServidor:
    'This is everything Supabase stores: a nonce and unreadable text. Neither names nor values ever leave your browser.',
  sinVariables: "This team doesn't have any variables yet.",
  colNombre: 'Name',
  colValor: 'Value',
  mostrar: 'Show',
  ocultar: 'Hide',
  editar: 'Edit',
  borrar: 'Delete',

  noDescifrable: '(could not decrypt)',
  alguien: 'Someone',
  avisoCambio: '{quien} changed {nombre}',
  avisoBorrado: '{quien} deleted {nombre}',
  noSosMiembro: "You're not a member of this team",
  yaNoSosMiembro: "You're no longer a member of this team",

  rol_dueno: 'owner',
  rol_editor: 'editor',
  rol_lector: 'viewer',
  estado_pendiente: 'pending',
  estado_activo: 'active',
};

const pt: Record<Clave, string> = {
  idioma: 'Idioma',
  cargando: 'Carregando…',
  salir: 'Sair',
  lema: 'O .env da sua equipe, criptografado de ponta a ponta.',
  probarDemo: 'Testar a demo',
  notaDemo: 'Entra com uma conta compartilhada de exemplo, editora da equipe «Acme API (demo)». Qualquer pessoa pode vê-la e editá-la: não guarde nada real.',
  pisarClave: 'Substituir a chave do Cofre que este navegador já tem pela da demo? A outra conta perderia o acesso às equipes dela neste navegador.',
  o: 'ou',
  heroBajada: 'Compartilhe variáveis de ambiente com sua equipe sem que o servidor consiga lê-las. Nem o Supabase, nem ninguém.',
  heroPunto1: 'Chaves pós-quânticas (ML-KEM-768 + X25519) geradas no seu navegador. A privada nunca sai do seu dispositivo.',
  heroPunto2: 'Convites de uso único: o dono confirma cada pessoa comparando uma impressão digital de 4 emojis.',
  heroPunto3: 'Papéis de dono, editor e leitor, e mudanças ao vivo: «ana@equipe.dev alterou STRIPE_KEY».',
  heroVosVes: 'O que você vê',
  heroServidorVe: 'O que o Supabase guarda',
  entrar: 'Entrar',
  crearCuenta: 'Criar conta',
  email: 'E-mail',
  contrasena: 'Senha',
  notaRegistro: 'Suas chaves são geradas neste navegador. A privada nunca sai deste dispositivo.',
  avisoOtraClave:
    'Este navegador já tem a chave de outra conta do Cofre. Se você criar uma conta nova aqui, essa outra conta perde o acesso às equipes dela neste navegador.',
  infoSinClave:
    'Este navegador ainda não tem uma chave do Cofre. Se você já tem conta, entre pelo dispositivo onde a criou; se não, escolha «{crear}».',
  contrasenaCorta: 'A senha deve ter pelo menos 8 caracteres',
  algoSalioMal: 'Algo deu errado',
  unMomento: 'Um momento…',

  misEquipos: 'Minhas equipes',
  sinEquipos: 'Você ainda não está em nenhuma equipe. Crie a primeira abaixo.',
  esperandoConfirmacion: '(aguardando confirmação)',
  nombreEquipoNuevo: 'nome da nova equipe',
  creando: 'Criando…',
  crearEquipo: 'Criar equipe',

  abriendoEquipo: 'Abrindo equipe…',
  noSePudoAbrirEquipo: 'Não foi possível abrir a equipe',
  volverEquipos: 'Voltar para minhas equipes',
  esperandoDueno: 'Aguardando o dono confirmar você.',
  tuHuella: 'Sua impressão digital, para o dono comparar com você por outro canal:',
  variables: 'Variáveis',
  miembros: 'Membros',
  cerrarAviso: 'Fechar aviso',
  huellaAria: 'impressão digital da chave',

  mensajeInvitacion: 'Você foi convidado para uma equipe no Cofre. Entre ou crie sua conta para aceitar.',
  aceptandoInvitacion: 'Aceitando convite…',
  entrasteComo: 'Pronto. Você entrou como',
  pendienteDeConfirmacion: ', aguardando confirmação.',
  duenoDebeConfirmar: 'O dono da equipe precisa confirmar sua impressão digital para dar acesso às variáveis.',
  irAlEquipo: 'Ir para a equipe',
  irAMisEquipos: 'Ir para minhas equipes',

  nMiembros: '{n} membro(s)',
  invitar: 'Convidar',
  rolInvitado: 'Papel da pessoa convidada',
  generarLink: 'Gerar link',
  cerrar: 'Fechar',
  copiar: 'Copiar',
  copiado: 'Copiado',
  notaLink: 'Uso único e expira em 24 horas. Quando a pessoa entrar, você verá a impressão digital dela para confirmá-la.',
  noSePudoCopiarLink: 'Não foi possível copiar; selecione o link manualmente',
  noSePudoCompletar: 'Não foi possível concluir a ação',
  claveNoAbierta: 'A chave da equipe ainda não foi aberta',
  colEmail: 'E-mail',
  colRol: 'Papel',
  colEstado: 'Status',
  colAcciones: 'Ações',
  vos: '(você)',
  confirmarTitulo: 'Confirme que a impressão digital coincide com a que essa pessoa vê',
  confirmar: 'Confirmar',
  sacarPregunta: 'Remover {email} da equipe?',
  sacar: 'Remover',
  notaHuella: 'Antes de confirmar, compare a impressão digital de 4 emojis com a que a outra pessoa vê na tela dela, por outro canal.',

  copiarEnv: 'Copiar como .env',
  descargarEnv: 'Baixar .env',
  verServidor: 'Ver como o servidor vê',
  nuevaVariable: 'Nova variável',
  rolLector: 'Seu papel é leitor',
  copiadoPortapapeles: 'Copiado para a área de transferência',
  noSePudoCopiar: 'Não foi possível copiar',
  nombreInvalido: 'O nome só pode ter letras, números e _ (e não pode começar com número)',
  nombreRepetido: 'Já existe uma variável com esse nome',
  borrarPregunta: 'Apagar {nombre}? Não dá para desfazer.',
  phNombre: 'NOME',
  phValor: 'valor',
  guardar: 'Salvar',
  cancelar: 'Cancelar',
  notaServidor:
    'Isto é tudo o que o Supabase guarda: um nonce e texto ilegível. Nem os nomes nem os valores saem do seu navegador.',
  sinVariables: 'Esta equipe ainda não tem variáveis.',
  colNombre: 'Nome',
  colValor: 'Valor',
  mostrar: 'Mostrar',
  ocultar: 'Ocultar',
  editar: 'Editar',
  borrar: 'Apagar',

  noDescifrable: '(não foi possível descriptografar)',
  alguien: 'Alguém',
  avisoCambio: '{quien} alterou {nombre}',
  avisoBorrado: '{quien} apagou {nombre}',
  noSosMiembro: 'Você não é membro desta equipe',
  yaNoSosMiembro: 'Você não é mais membro desta equipe',

  rol_dueno: 'dono',
  rol_editor: 'editor',
  rol_lector: 'leitor',
  estado_pendiente: 'pendente',
  estado_activo: 'ativo',
};

const DICCIONARIOS: Record<Idioma, Record<Clave, string>> = { es, en, pt };

// Mensajes que llegan como Error desde db.ts, crypto.ts, la Edge Function o Supabase Auth.
// Se buscan enteros y, si no, por partes "contexto: detalle" (así arma los mensajes db.ts).
const ERRORES: Record<Exclude<Idioma, 'es'>, Record<string, string>> & { es: Record<string, string> } = {
  es: {
    'Invalid login credentials': 'Email o contraseña incorrectos',
    'User already registered': 'Ya existe una cuenta con ese email',
  },
  en: {
    'No tenés permiso para hacer esto en este equipo': "You don't have permission to do this in this team",
    'Ya existe': 'Already exists',
    'No existe o no tenés permiso': "It doesn't exist or you don't have permission",
    'No hay sesión iniciada': 'You are not signed in',
    'No se pudo crear la cuenta': "Couldn't create the account",
    'La cuenta se creó pero no hay sesión: desactivá "Confirm email" en Supabase Auth (ver supabase/README.md)':
      'The account was created but there is no session: turn off "Confirm email" in Supabase Auth (see supabase/README.md)',
    'No se pudo guardar el perfil': "Couldn't save the profile",
    'No se pudo iniciar sesión': "Couldn't sign in",
    'No se pudo crear el equipo': "Couldn't create the team",
    'Se creó el equipo pero no se pudo agregar al dueño': "The team was created but the owner couldn't be added",
    'No se pudo crear la invitación': "Couldn't create the invitation",
    'No se pudo canjear la invitación': "Couldn't redeem the invitation",
    'Esta invitación ya se usó o venció': 'This invitation was already used or has expired',
    'Ya sos miembro de este equipo': "You're already a member of this team",
    'Falta el token de sesión': 'Missing session token',
    'Sesión inválida': 'Invalid session',
    'No se pudo activar al miembro': "Couldn't activate the member",
    'No se pudo cambiar el rol': "Couldn't change the role",
    'No se pudo sacar al miembro': "Couldn't remove the member",
    'No se pudo guardar la variable': "Couldn't save the variable",
    'No se pudo borrar la variable': "Couldn't delete the variable",
    'No hay clave privada en este dispositivo': 'There is no private key on this device',
    'No se pudo descifrar: clave incorrecta o datos alterados': "Couldn't decrypt: wrong key or tampered data",
    'Variable con formato inválido': 'Variable has an invalid format',
    'Clave pública inválida': 'Invalid public key',
    'No se encontró tu clave pública en este dispositivo': 'Your public key was not found on this device',
  },
  pt: {
    'No tenés permiso para hacer esto en este equipo': 'Você não tem permissão para fazer isso nesta equipe',
    'Ya existe': 'Já existe',
    'No existe o no tenés permiso': 'Não existe ou você não tem permissão',
    'No hay sesión iniciada': 'Você não está conectado',
    'No se pudo crear la cuenta': 'Não foi possível criar a conta',
    'La cuenta se creó pero no hay sesión: desactivá "Confirm email" en Supabase Auth (ver supabase/README.md)':
      'A conta foi criada, mas não há sessão: desative "Confirm email" no Supabase Auth (veja supabase/README.md)',
    'No se pudo guardar el perfil': 'Não foi possível salvar o perfil',
    'No se pudo iniciar sesión': 'Não foi possível entrar',
    'No se pudo crear el equipo': 'Não foi possível criar a equipe',
    'Se creó el equipo pero no se pudo agregar al dueño': 'A equipe foi criada, mas não foi possível adicionar o dono',
    'No se pudo crear la invitación': 'Não foi possível criar o convite',
    'No se pudo canjear la invitación': 'Não foi possível resgatar o convite',
    'Esta invitación ya se usó o venció': 'Este convite já foi usado ou expirou',
    'Ya sos miembro de este equipo': 'Você já é membro desta equipe',
    'Falta el token de sesión': 'Falta o token de sessão',
    'Sesión inválida': 'Sessão inválida',
    'No se pudo activar al miembro': 'Não foi possível ativar o membro',
    'No se pudo cambiar el rol': 'Não foi possível alterar o papel',
    'No se pudo sacar al miembro': 'Não foi possível remover o membro',
    'No se pudo guardar la variable': 'Não foi possível salvar a variável',
    'No se pudo borrar la variable': 'Não foi possível apagar a variável',
    'No hay clave privada en este dispositivo': 'Não há chave privada neste dispositivo',
    'No se pudo descifrar: clave incorrecta o datos alterados': 'Não foi possível descriptografar: chave incorreta ou dados alterados',
    'Variable con formato inválido': 'Variável com formato inválido',
    'Clave pública inválida': 'Chave pública inválida',
    'No se encontró tu clave pública en este dispositivo': 'Sua chave pública não foi encontrada neste dispositivo',
    'Invalid login credentials': 'E-mail ou senha incorretos',
    'User already registered': 'Já existe uma conta com esse e-mail',
  },
};

export function traducirError(mensaje: string, idioma: Idioma): string {
  const tabla = ERRORES[idioma];
  if (tabla[mensaje]) return tabla[mensaje];
  const i = mensaje.indexOf(': ');
  if (i > 0 && tabla[mensaje.slice(0, i)]) {
    return `${tabla[mensaje.slice(0, i)]}: ${traducirError(mensaje.slice(i + 2), idioma)}`;
  }
  return mensaje;
}

export function traducir(idioma: Idioma, clave: Clave, params?: Record<string, string | number>): string {
  const texto = DICCIONARIOS[idioma][clave] ?? es[clave];
  return params ? texto.replace(/\{(\w+)\}/g, (m, p: string) => (p in params ? String(params[p]) : m)) : texto;
}

const CLAVE_LS = 'cofre.idioma';

function idiomaInicial(): Idioma {
  try {
    const guardado = localStorage.getItem(CLAVE_LS);
    if (guardado === 'es' || guardado === 'en' || guardado === 'pt') return guardado;
  } catch {
    /* sin almacenamiento: se usa el del navegador */
  }
  const pedidos = typeof navigator !== 'undefined' ? navigator.languages ?? [navigator.language] : [];
  for (const p of pedidos) {
    const base = p.toLowerCase().slice(0, 2);
    if (base === 'es' || base === 'en' || base === 'pt') return base;
  }
  return 'en';
}

type Ctx = {
  idioma: Idioma;
  setIdioma: (i: Idioma) => void;
  t: (clave: Clave, params?: Record<string, string | number>) => string;
  /** Texto de un error para mostrar: traduce los mensajes conocidos y usa `respaldo` si no es un Error. */
  te: (err: unknown, respaldo: Clave) => string;
};

const IdiomaCtx = createContext<Ctx | null>(null);

export function IdiomaProvider({ children }: { children: ReactNode }) {
  const [idioma, setIdiomaEstado] = useState<Idioma>(idiomaInicial);

  useEffect(() => {
    document.documentElement.lang = idioma;
  }, [idioma]);

  const setIdioma = useCallback((i: Idioma) => {
    setIdiomaEstado(i);
    try {
      localStorage.setItem(CLAVE_LS, i);
    } catch {
      /* sin almacenamiento: dura hasta recargar */
    }
  }, []);

  const valor = useMemo<Ctx>(
    () => ({
      idioma,
      setIdioma,
      t: (clave, params) => traducir(idioma, clave, params),
      te: (err, respaldo) => (err instanceof Error ? traducirError(err.message, idioma) : traducir(idioma, respaldo)),
    }),
    [idioma, setIdioma],
  );
  return <IdiomaCtx.Provider value={valor}>{children}</IdiomaCtx.Provider>;
}

export function useIdioma(): Ctx {
  const c = useContext(IdiomaCtx);
  if (!c) throw new Error('Falta IdiomaProvider');
  return c;
}

export function SelectorIdioma() {
  const { idioma, setIdioma, t } = useIdioma();
  return (
    <select className="selector-idioma" aria-label={t('idioma')} value={idioma} onChange={(e) => setIdioma(e.target.value as Idioma)}>
      {IDIOMAS.map((i) => (
        <option key={i.codigo} value={i.codigo}>{i.nombre}</option>
      ))}
    </select>
  );
}
