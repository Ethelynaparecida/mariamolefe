import { Component, OnInit, OnDestroy } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Router } from '@angular/router';
import { Subscription, interval, startWith, switchMap, takeUntil } from 'rxjs';
import { LoginService } from '../service/login.service';
import { ApiService } from '../service/api.service';

@Component({
  selector: 'app-position',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './position.component.html',
  styleUrls: ['./position.component.less']
})
export class PositionComponent implements OnInit, OnDestroy {

  usuarioNome: string | null = null;
  private usuarioTelefone: string | null = null;
  posicao: number = -2; // -2 = Carregando
  isLoading: boolean = true;
  cancelMessage: string | null = null;
  canReplaceSong: boolean = false;
  private pollingSubscription: Subscription | null = null;
  private readonly POLLING_INTERVAL_MS = 3000; 

  private errorCounter: number = 0;
  private readonly MAX_ERRORS = 3; // Desiste após 3 falhas seguidas

  constructor(
    private loginService: LoginService,
    private apiService: ApiService,
    private router: Router
  ) {}

  ngOnInit(): void {
    const usuario = this.loginService.getUsuarioLogado();
    if (!usuario) {
      this.router.navigate(['/login']);
      return;
    }
    const pos = this.loginService.getPosicao();
    console.log(" posicaoooooo dois " + pos);
   /* if(pos === null || pos === undefined || pos === '0'){
      this.loginService.fazerLogout();
      return
    }*/

    this.usuarioNome = usuario.nome;
    this.usuarioTelefone = usuario.telefone;
    this.startPolling();
  }

  ngOnDestroy(): void {
    this.stopPolling();
  }

  startPolling(): void {
    console.log(" comecou startpolling " );
    if (this.pollingSubscription || !this.usuarioTelefone) { return; }
    this.pollingSubscription = interval(this.POLLING_INTERVAL_MS)
      .pipe(
        startWith(0), 
        switchMap(() => this.apiService.verPosicao(this.usuarioTelefone!)),
        takeUntil(this.loginService.logout$) 
      )
      .subscribe({
        next: (response) => {
          this.posicao = response.position;
          this.canReplaceSong = this.posicao > 1;

          if (this.posicao >= 0 && this.posicao !== -1) {
            this.cancelMessage = null;
          }

          this.apiService.getCancelStatus(this.usuarioTelefone!).subscribe({
            next: (cancelStatus) => this.setCancelMessage(cancelStatus),
            error: () => this.setCancelMessage(null)
          });

          this.isLoading = false;
          this.errorCounter = 0;
          this.loginService.salvarPosicao(String(this.posicao));
          if (this.posicao === -1) { this.stopPolling(); }

        },
        error: (err) => {
          console.error("Erro ao verificar posição:", err);
          this.isLoading = false;
          this.errorCounter++;
          
          if (this.errorCounter >= this.MAX_ERRORS) {
            console.warn(`[Auto-Logout] Falhou ${this.MAX_ERRORS} vezes. A forçar o logout.`);
            this.stopPolling();
            this.loginService.fazerLogout(); // Força o logout!
          }
        }
      });
  }

  stopPolling(): void {
    if (this.pollingSubscription) {
      this.pollingSubscription.unsubscribe();
      this.pollingSubscription = null;
    }
  }

  setCancelMessage(response: { cancelada?: boolean; mensagem?: string } | null): void {
    if (!response || response.cancelada !== true) {
      this.cancelMessage = null;
      return;
    }

    this.cancelMessage = response.mensagem || 'Sua música foi removida da fila.';
  }

  adicionarOutraMusica(): void {
    this.cancelMessage = null;
    this.loginService.salvarPosicao(null);
    this.router.navigate(['/buscar']);
  }

  trocarMusica(): void {
    this.router.navigate(['/buscar']);
  }

  fazerLogout(): void {
    if (!window.confirm('Você deseja mesmo sair do karaokê e remover sua música da fila?\n\nEssa ação não pode ser desfeita.')) {
      return;
    }

    this.stopPolling();
    this.loginService.fazerLogout();
  }
}