// Часы для секундомера и таймера. Время считается по системным часам, а не по числу сработавших тиков setInterval:
// тики могут опаздывать или пропадать (скрытое окно, нагрузка), и счёт «+10 мс за тик» уходил бы от реального времени.
// Источник времени передаётся параметром, чтобы классы можно было проверять без реального ожидания.

/** Секундомер: считает вверх, умеет паузу и сброс. Источник времени монотонный (performance.now). */
export class StopwatchClock {
  private accumulated = 0;
  private startedAt: number | null = null;

  private readonly now: () => number;

  constructor(now: () => number = () => performance.now()) {
    this.now = now;
  }

  get running(): boolean {
    return this.startedAt !== null;
  }

  start(): void {
    if (this.startedAt === null) this.startedAt = this.now();
  }

  pause(): void {
    if (this.startedAt !== null) {
      this.accumulated += this.now() - this.startedAt;
      this.startedAt = null;
    }
  }

  reset(): void {
    this.accumulated = 0;
    this.startedAt = null;
  }

  /** Сколько миллисекунд прошло. */
  elapsed(): number {
    return this.accumulated + (this.startedAt !== null ? this.now() - this.startedAt : 0);
  }
}

/**
 * Таймер обратного отсчёта по конечной метке времени. Источник времени: Date.now (настенные часы),
 * поэтому после сна компьютера таймер срабатывает вовремя, а не «замирает».
 */
export class Countdown {
  private remainingMs = 0; // сколько осталось, пока таймер стоит
  private endAt: number | null = null; // когда закончится, пока таймер идёт

  private readonly now: () => number;

  constructor(now: () => number = () => Date.now()) {
    this.now = now;
  }

  get running(): boolean {
    return this.endAt !== null;
  }

  /** Задаёт оставшееся время (таймер при этом ставится на паузу). */
  set(ms: number): void {
    this.remainingMs = Math.max(0, ms);
    this.endAt = null;
  }

  /** Добавляет время и к идущему, и к остановленному таймеру. */
  add(ms: number): void {
    if (this.endAt !== null) this.endAt += ms;
    else this.remainingMs = Math.max(0, this.remainingMs + ms);
  }

  /** Запускает отсчёт. Если времени нет, ничего не делает. */
  start(): void {
    if (this.endAt === null && this.remainingMs > 0) this.endAt = this.now() + this.remainingMs;
  }

  pause(): void {
    if (this.endAt !== null) {
      this.remainingMs = Math.max(0, this.endAt - this.now());
      this.endAt = null;
    }
  }

  reset(): void {
    this.remainingMs = 0;
    this.endAt = null;
  }

  /** Сколько миллисекунд осталось. */
  remaining(): number {
    return this.endAt !== null ? Math.max(0, this.endAt - this.now()) : this.remainingMs;
  }

  /** Идёт и время вышло. */
  get finished(): boolean {
    return this.endAt !== null && this.remaining() === 0;
  }

  /** Секунды для показа на экране: округление вверх, чтобы «00:00» появлялось только в момент окончания. */
  remainingSeconds(): number {
    return Math.ceil(this.remaining() / 1000);
  }
}
