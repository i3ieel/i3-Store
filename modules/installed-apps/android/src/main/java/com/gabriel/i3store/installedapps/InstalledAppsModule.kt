package com.gabriel.i3store.installedapps

import android.content.Intent
import android.content.pm.PackageManager
import android.os.Build
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

/**
 * Detecção real de aplicativos instalados para a i3-Store.
 *
 * Usa PackageManager.getPackageInfo (versão instalada) e
 * getLaunchIntentForPackage (abrir o aplicativo). Para o Android deixar a
 * loja enxergar os aplicativos do catálogo — inclusive futuros, ainda
 * não declarados em lugar nenhum — o manifesto declara <queries> com a
 * assinatura de intent MAIN/LAUNCHER (ver plugins/withStoreQueries.js):
 * todo aplicativo inicializável fica visível, sem QUERY_ALL_PACKAGES.
 */
class InstalledAppsModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("InstalledApps")

    // Retorna { installed, versionName, versionCode } de um pacote.
    AsyncFunction("getPackageInfo") { packageName: String ->
      val context = appContext.reactContext
        ?: return@AsyncFunction mapOf(
          "installed" to false,
          "versionName" to null,
          "versionCode" to null
        )
      try {
        val pm = context.packageManager
        val info = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
          pm.getPackageInfo(packageName, PackageManager.PackageInfoFlags.of(0))
        } else {
          @Suppress("DEPRECATION")
          pm.getPackageInfo(packageName, 0)
        }
        val code: Long = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
          info.longVersionCode
        } else {
          @Suppress("DEPRECATION")
          info.versionCode.toLong()
        }
        mapOf(
          "installed" to true,
          "versionName" to info.versionName,
          "versionCode" to code
        )
      } catch (e: PackageManager.NameNotFoundException) {
        mapOf(
          "installed" to false,
          "versionName" to null,
          "versionCode" to null
        )
      }
    }

    // Abre o aplicativo pelo intent de lançamento. Retorna false se não
    // estiver instalado ou não tiver tela inicial.
    AsyncFunction("openApp") { packageName: String ->
      val context = appContext.reactContext ?: return@AsyncFunction false
      val intent: Intent? = context.packageManager.getLaunchIntentForPackage(packageName)
      if (intent == null) {
        false
      } else {
        intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        try {
          context.startActivity(intent)
          true
        } catch (e: Exception) {
          false
        }
      }
    }
  }
}
