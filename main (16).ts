import { serve } from '../../../libs/shared-rest/src';
import { AppModule } from './app/app.module';

void serve(AppModule, 'Readme Users', 3000);

