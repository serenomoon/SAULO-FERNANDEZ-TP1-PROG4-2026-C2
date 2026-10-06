import { Component, Input } from '@angular/core';
import { CommonModule } from '@angular/common';

@Component({
  selector: 'app-loading-spinner',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './loading-spinner.component.html',
  styleUrl: './loading-spinner.component.css'
})
export class LoadingSpinnerComponent {
  @Input() message: string = 'PROCESANDO TELEMETRÍA Y DATOS DE RED...';
  @Input() fullScreen: boolean = false;
  @Input() subMessage: string = 'MUTHUR_6000 // CONEXIÓN ESTABLECIDA';
}
