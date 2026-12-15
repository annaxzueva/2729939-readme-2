import { serve } from '../../../libs/shared-rest/src';
import { AppModule } from './app/app.module';

void serve(AppModule, 'Readme Gateway', 3001);

