export class RiotAccountAlreadyLinkedError extends Error {
  constructor() {
    super('Esta conta Riot já está vinculada a outro usuário Discord.');
    this.name = 'RiotAccountAlreadyLinkedError';
  }
}
