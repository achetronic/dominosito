const NAME_KEY = 'dominosito_player_name';
const AVATAR_KEY = 'dominosito_player_avatar';
const TOKEN_KEY = 'dominosito_player_token';
const LEGACY = {
  name: 'domino_player_name',
  avatar: 'domino_player_avatar',
  token: 'domino_player_token',
};

export const playerToken = sessionStorage.getItem(TOKEN_KEY)
  || sessionStorage.getItem(LEGACY.token)
  || crypto.randomUUID();
sessionStorage.setItem(TOKEN_KEY, playerToken);

export function storedName() {
  return localStorage.getItem(NAME_KEY) || localStorage.getItem(LEGACY.name) || '';
}

export function storedAvatar() {
  return localStorage.getItem(AVATAR_KEY) || localStorage.getItem(LEGACY.avatar) || '🐶';
}

export function saveName(name) {
  localStorage.setItem(NAME_KEY, name);
}

export function saveAvatar(avatar) {
  localStorage.setItem(AVATAR_KEY, avatar);
}
