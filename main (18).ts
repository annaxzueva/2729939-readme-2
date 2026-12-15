import { serve } from '../../../libs/shared-rest/src';
import { queues } from '../../../libs/shared-rest/src/rmq';
import { AppModule } from './app/app.module';

void serve(AppModule, 'Readme Users', 3000, queues.users);

