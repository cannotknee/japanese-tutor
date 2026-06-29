import { v4 as uuidv4 } from 'uuid';
import type { Session, Turn } from './types';

const sessions = new Map<string, Session>();

export function createSession(): Session {
  const session: Session = {
    id: uuidv4(),
    turns: [],
    startedAt: new Date().toISOString(),
  };
  sessions.set(session.id, session);
  return session;
}

export function getSession(id: string): Session | undefined {
  return sessions.get(id);
}

export function addTurn(sessionId: string, turn: Omit<Turn, 'id' | 'createdAt'>): Turn {
  const session = sessions.get(sessionId);
  if (!session) throw new Error(`Session ${sessionId} not found`);

  const newTurn: Turn = {
    ...turn,
    id: uuidv4(),
    createdAt: new Date().toISOString(),
  };
  session.turns.push(newTurn);
  return newTurn;
}
