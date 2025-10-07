import { describe, it, expect } from 'vitest';
import app from '../index';

describe('Health Endpoints', () => {
  describe('GET /', () => {
    it('should return API status', async () => {
      const res = await app.request('/');
      
      expect(res.status).toBe(200);
      const data = await res.json();
      expect(data.message).toBe('Shop Edge API is running!');
      expect(data.timestamp).toBeDefined();
    });
  });

  describe('GET /api/health', () => {
    it('should return health status', async () => {
      const res = await app.request('/api/health');
      
      expect(res.status).toBe(200);
      const data = await res.json();
      expect(data.status).toBe('ok');
      expect(data.timestamp).toBeDefined();
    });
  });
});
