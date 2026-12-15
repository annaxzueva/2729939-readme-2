import { Injectable } from '@nestjs/common';

@Injectable()
export class AppService {
  services() {
    return [
      { name: 'users', docs: 'http://127.0.0.1:3000/docs' },
      { name: 'posts', docs: 'http://127.0.0.1:3002/docs' },
      { name: 'media', docs: 'http://127.0.0.1:3003/docs' },
    ];
  }
}

