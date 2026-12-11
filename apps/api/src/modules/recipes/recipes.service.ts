import { Injectable } from '@nestjs/common';

import { RecipesRepository } from './recipes.repository';
import { RecipeAggregate } from './domain/recipe.aggregate';
import { ListRecipesQueryDto } from './dto/list-recipes-query.dto';
import { DomainEventBus } from '../../core/events/domain-event-bus.service';
import { DOMAIN_EVENTS } from '../../core/events/domain-events';
import { RecipePublicationStatus } from '@prisma/client';

@Injectable()
export class RecipesService {
  constructor(
    private readonly recipesRepository: RecipesRepository,
    private readonly events: DomainEventBus,
  ) {}

  async create(
    tenantId: string,
    userId: string,
    dto: {
      productId: string;
      items: {
        inventoryItemId: string;
        quantity: number;
        unit?: string;
      }[];
    },
  ) {
    const aggregate = RecipeAggregate.create({
      id: `RC-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      tenantId,
      productId: dto.productId,
      items: dto.items,
      createdAt: new Date(),
    });

    const recipe = await this.recipesRepository.createRecipe({
      tenantId,
      userId,
      productId: aggregate.productId,
      items: aggregate.items,
    });
    await this.publishChange(
      tenantId,
      recipe.productId,
      recipe.revision,
      'created',
    );
    return recipe;
  }

  findByProduct(productId: string, tenantId: string) {
    return this.recipesRepository.findByProduct(productId, tenantId);
  }

  update(
    tenantId: string,
    userId: string,
    productId: string,
    dto: {
      expectedRevision: number;
      items: { inventoryItemId: string; quantity: number; unit?: string }[];
    },
  ) {
    return this.recipesRepository
      .updateRecipe({
        tenantId,
        userId,
        productId,
        expectedRevision: dto.expectedRevision,
        items: dto.items,
      })
      .then(async (recipe) => {
        await this.publishChange(
          tenantId,
          productId,
          recipe.revision,
          'updated',
        );
        return recipe;
      });
  }

  async archive(productId: string, tenantId: string, userId: string) {
    const recipe = await this.recipesRepository.archiveRecipe(
      productId,
      tenantId,
      userId,
    );
    if (recipe) {
      await this.publishChange(
        tenantId,
        productId,
        recipe.revision,
        'archived',
      );
    }
    return recipe;
  }

  async restore(productId: string, tenantId: string, userId: string) {
    const recipe = await this.recipesRepository.restoreRecipe(
      productId,
      tenantId,
      userId,
    );
    if (recipe) {
      await this.publishChange(
        tenantId,
        productId,
        recipe.revision,
        'restored',
      );
    }
    return recipe;
  }

  async duplicate(
    tenantId: string,
    userId: string,
    productId: string,
    targetProductId: string,
  ) {
    const recipe = await this.recipesRepository.duplicateRecipe({
      tenantId,
      userId,
      productId,
      targetProductId,
    });
    await this.publishChange(
      tenantId,
      targetProductId,
      recipe.revision,
      'duplicated',
    );
    return recipe;
  }

  async setPublicationStatus(
    tenantId: string,
    userId: string,
    productId: string,
    expectedRevision: number,
    publicationStatus: RecipePublicationStatus,
  ) {
    const recipe = await this.recipesRepository.setPublicationStatus({
      tenantId,
      userId,
      productId,
      expectedRevision,
      publicationStatus,
    });
    await this.publishChange(
      tenantId,
      productId,
      recipe.revision,
      publicationStatus === RecipePublicationStatus.PUBLISHED
        ? 'published'
        : 'unpublished',
    );
    return recipe;
  }

  estimateCost(tenantId: string, productId: string) {
    return this.recipesRepository.estimateCost(tenantId, productId);
  }

  findAll(tenantId: string, query: ListRecipesQueryDto) {
    return this.recipesRepository.findAll(tenantId, query);
  }

  findByInventoryItem(
    inventoryItemId: string,
    tenantId: string,
    query: ListRecipesQueryDto,
  ) {
    return this.recipesRepository.findByInventoryItem(
      inventoryItemId,
      tenantId,
      query,
    );
  }

  private publishChange(
    tenantId: string,
    productId: string,
    revision: number,
    action:
      | 'created'
      | 'updated'
      | 'archived'
      | 'restored'
      | 'duplicated'
      | 'published'
      | 'unpublished',
  ) {
    return this.events.publish({
      type: DOMAIN_EVENTS.RECIPE_CHANGED,
      payload: { tenantId, productId, revision, action },
    });
  }
}
