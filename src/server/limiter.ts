import { DurableObject } from "cloudflare:workers";

/** Counts uploads per IP and per day, and runs the job queue. Filled in by tasks 2.2 and 3.1. */
export class Limiter extends DurableObject<Env> {}
