import { Handler } from './Handler';
import { ProtectionController } from './ProtectionController';

type ChainRequest = { token: string | null };
type ChainResult = { success: true, message?: string } | { success: false, message: string };

class EchoHandler extends Handler<ChainRequest, Promise<ChainResult>> {
  handle(request: ChainRequest): Promise<ChainResult> {
    return Promise.resolve({ success: true as const, message: request.token ?? '' });
  }
}

function buildChain(echo: EchoHandler): Handler<ChainRequest, Promise<ChainResult>> {
  // Явная типизация массива: у ProtectionController и EchoHandler разные объявленные
  // типы ответа, общий знаменатель задаёт цепочка.
  const handlers: Handler<ChainRequest, Promise<ChainResult>>[] = [
    new ProtectionController(),
    echo,
  ];
  return Handler.chain(handlers);
}

describe('ProtectionController', () => {
  it('should reject a request without a token and not call the next handler', async () => {
    const echo = new EchoHandler();
    const spy = jest.spyOn(echo, 'handle');

    await expect(buildChain(echo).handle({ token: null }))
      .resolves.toEqual({ success: false, message: 'Invalid Token' });
    expect(spy).not.toHaveBeenCalled();
  });

  it('should pass a request with a token to the next handler', async () => {
    await expect(buildChain(new EchoHandler()).handle({ token: 'token' }))
      .resolves.toEqual({ success: true, message: 'token' });
  });
});
