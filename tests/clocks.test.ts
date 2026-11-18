// @vitest-environment node
import { describe, it, expect } from 'vitest';
import { StopwatchClock, Countdown } from '../src/utils/clocks';

const fakeNow = (start = 1000) => {
  let t = start;
  return { now: () => t, advance: (ms: number) => { t += ms; } };
};

describe('StopwatchClock', () => {
  it('counts real elapsed time regardless of how often it is polled', () => {
    const c = fakeNow();
    const sw = new StopwatchClock(c.now);
    sw.start();
    c.advance(5000); // за 5 секунд никто ни разу не спросил время (скрытое окно, замедленные таймеры)
    expect(sw.elapsed()).toBe(5000);
    c.advance(1234);
    expect(sw.elapsed()).toBe(6234);
  });

  it('pauses, resumes and keeps the accumulated time', () => {
    const c = fakeNow();
    const sw = new StopwatchClock(c.now);
    sw.start();
    c.advance(2000);
    sw.pause();
    c.advance(10_000); // пауза не считается
    expect(sw.elapsed()).toBe(2000);
    expect(sw.running).toBe(false);
    sw.start();
    c.advance(500);
    expect(sw.elapsed()).toBe(2500);
  });

  it('start and pause are idempotent', () => {
    const c = fakeNow();
    const sw = new StopwatchClock(c.now);
    sw.start();
    c.advance(1000);
    sw.start(); // повторный start не должен сбрасывать точку отсчёта
    c.advance(1000);
    expect(sw.elapsed()).toBe(2000);
    sw.pause();
    sw.pause();
    expect(sw.elapsed()).toBe(2000);
  });

  it('resets while running and while paused', () => {
    const c = fakeNow();
    const sw = new StopwatchClock(c.now);
    sw.start();
    c.advance(3000);
    sw.reset();
    expect(sw.elapsed()).toBe(0);
    expect(sw.running).toBe(false);
    sw.start();
    c.advance(100);
    expect(sw.elapsed()).toBe(100);
  });
});

describe('Countdown', () => {
  it('finishes exactly when the end time is reached', () => {
    const c = fakeNow();
    const cd = new Countdown(c.now);
    cd.set(10_000);
    cd.start();
    expect(cd.running).toBe(true);
    expect(cd.finished).toBe(false);
    c.advance(9999);
    expect(cd.remaining()).toBe(1);
    expect(cd.finished).toBe(false);
    c.advance(1);
    expect(cd.remaining()).toBe(0);
    expect(cd.finished).toBe(true);
  });

  it('still fires on time after a long stall (sleep, hidden window)', () => {
    const c = fakeNow();
    const cd = new Countdown(c.now);
    cd.set(60_000);
    cd.start();
    c.advance(10 * 60_000); // 10 минут без единого тика
    expect(cd.finished).toBe(true);
    expect(cd.remaining()).toBe(0); // не уходит в минус
  });

  it('pauses and resumes with the remaining time preserved', () => {
    const c = fakeNow();
    const cd = new Countdown(c.now);
    cd.set(10_000);
    cd.start();
    c.advance(4000);
    cd.pause();
    expect(cd.remaining()).toBe(6000);
    c.advance(100_000); // пауза не тратит время
    expect(cd.remaining()).toBe(6000);
    cd.start();
    c.advance(6000);
    expect(cd.finished).toBe(true);
  });

  it('adds time to a stopped and to a running timer', () => {
    const c = fakeNow();
    const cd = new Countdown(c.now);
    cd.add(30_000);
    cd.add(60_000);
    expect(cd.remaining()).toBe(90_000);
    cd.start();
    c.advance(10_000);
    cd.add(5_000);
    expect(cd.remaining()).toBe(85_000);
  });

  it('does not start with no time left, and reset clears everything', () => {
    const c = fakeNow();
    const cd = new Countdown(c.now);
    cd.start();
    expect(cd.running).toBe(false);
    cd.set(5000);
    cd.start();
    cd.reset();
    expect(cd.running).toBe(false);
    expect(cd.remaining()).toBe(0);
  });

  it('rounds seconds up so 00:00 appears only when the time is really out', () => {
    const c = fakeNow();
    const cd = new Countdown(c.now);
    cd.set(3000);
    cd.start();
    expect(cd.remainingSeconds()).toBe(3);
    c.advance(1);
    expect(cd.remainingSeconds()).toBe(3);
    c.advance(1999);
    expect(cd.remainingSeconds()).toBe(1);
    c.advance(1000);
    expect(cd.remainingSeconds()).toBe(0);
  });

  it('ignores negative values', () => {
    const cd = new Countdown(fakeNow().now);
    cd.set(-500);
    expect(cd.remaining()).toBe(0);
    cd.add(-100);
    expect(cd.remaining()).toBe(0);
  });
});
