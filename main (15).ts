import { serve } from '../../../libs/shared-rest/src';
import { queues, rabbitUrl } from '../../../libs/shared-rest/src/rmq';
import { AppModule } from './app/app.module';

rabbitUrl();
void serve(AppModule, 'Readme Mail', 3004, queues.mail);

